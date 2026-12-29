import { error, type RequestEvent } from '@sveltejs/kit';
import { canSee } from '#lib/presence.js';
import type { Viewer } from '#lib/calendar/filters.js';
import { listFamilyMembers } from './families.js';
import { FormError, formFail, raw } from './validation.js';
import * as shopping from './shopping.js';
import type { Family } from './db/schema.js';
import { cachedOffer, offerSettings, offersForItems } from './offers/index.js';
import { todayFor } from './today.js';
import { CATEGORY_KEYS, normalizeOrder } from '#lib/shopping/categories.js';
import { itemKey } from '#lib/shopping/parse.js';
import { bestOffer, offerFits } from '#lib/shopping/offers.js';
import { parsePrice, priceItem, priceTotal, type ItemPrice } from '#lib/shopping/prices.js';
import { listPantry } from './pantry.js';
import { getPicnicAccount, picnicDelivery, picnicPrices, type PicnicPrice } from './picnic.js';
import { aliasesFor, offerAliasesFor, queueAliases, setManualAliases } from './shopping-aliases.js';
import { PANTRY_SOON_DAYS, expiringSoon } from '#lib/pantry.js';

/** Was die Liste zu einem Angebot zeigt */
export type OfferHint = {
	id: string;
	retailer: string;
	name: string;
	brand: string | null;
	price: number;
	oldPrice: number | null;
	size: string | null;
	validTo: string | null;
	url: string;
};

export type ShoppingActor = { familyId: string; memberId: string | null; canManage: boolean };

const LIST_ICONS = ['🛒', '🧴', '🏪', '🥬', '🧺', '🏠', '🎁', '🔨', '💊', '🐾'];

function listForm(form: FormData) {
	const name = raw(form, 'name').trim();
	if (!name || name.length > 40)
		throw new FormError('Bitte einen Namen (max. 40 Zeichen) angeben.');
	const icon = raw(form, 'icon');
	return { name, icon: LIST_ICONS.includes(icon) ? icon : '🛒' };
}

export { LIST_ICONS };

/** Gemeinsame Formular-Aktionen für App und Tablet. */
/** „Geheim vor …“ aus dem Bearbeiten-Dialog (nie vor sich selbst) */
async function secretFor(a: ShoppingActor, form: FormData) {
	const ids = new Set((await listFamilyMembers(a.familyId)).map((m) => m.id));
	return [
		...new Set(
			form
				.getAll('hiddenFrom')
				.filter((v): v is string => typeof v === 'string' && ids.has(v) && v !== a.memberId)
		)
	];
}

export function shoppingActions(
	actor: (event: RequestEvent) => Promise<ShoppingActor> | ShoppingActor
) {
	async function run(
		event: RequestEvent,
		fn: (a: ShoppingActor, form: FormData) => Promise<Record<string, unknown> | void>
	) {
		const form = await event.request.formData();
		try {
			const a = await actor(event);
			return (await fn(a, form)) ?? { ok: true };
		} catch (e) {
			return formFail(e);
		}
	}

	function requireManage(a: ShoppingActor) {
		if (!a.canManage) error(403, 'Nur Eltern können Listen verwalten.');
	}

	return {
		add: (event: RequestEvent) =>
			run(event, async (a, form) => {
				const { item, merged } = await shopping.addItem({
					familyId: a.familyId,
					listId: raw(form, 'listId'),
					input: raw(form, 'item'),
					memberId: a.memberId
				});
				return { added: item.name, merged };
			}),

		toggle: (event: RequestEvent) =>
			run(event, async (a, form) => {
				const ok = await shopping.setChecked(
					a.familyId,
					raw(form, 'id'),
					raw(form, 'checked') === 'true'
				);
				if (!ok) throw new FormError('Artikel nicht gefunden.');
			}),

		update: (event: RequestEvent) =>
			run(event, async (a, form) => {
				let price: number | null | undefined;
				if (form.has('price')) {
					price = parsePrice(raw(form, 'price'));
					if (Number.isNaN(price)) {
						throw new FormError('Preis bitte als Zahl, z. B. 1,49.', 'price');
					}
				}
				const ok = await shopping.updateItem(a.familyId, raw(form, 'id'), {
					name: raw(form, 'name'),
					quantity: raw(form, 'quantity'),
					category: raw(form, 'category'),
					price,
					...(form.has('secretShown') && a.memberId ? { hiddenFrom: await secretFor(a, form) } : {})
				});
				if (!ok) throw new FormError('Artikel nicht gefunden.');
				if (form.has('aliases')) {
					const [picnic, offers] = await Promise.all([
						getPicnicAccount(a.familyId),
						offerSettings(a.familyId)
					]);
					if (picnic || offers.offersZip) {
						await setManualAliases(
							a.familyId,
							raw(form, 'name').trim(),
							raw(form, 'aliases').slice(0, 200),
							picnic?.country ?? 'DE'
						);
					}
				}
				return { updated: true };
			}),

		/** Angebot aus der Nähe an einen Artikel der Liste hängen */
		takeOffer: (event: RequestEvent) =>
			run(event, async (a, form) => {
				const family = await offerSettings(a.familyId);
				const found = cachedOffer(family.offersZip, raw(form, 'offerId'));
				if (!found) throw new FormError('Das Angebot ist nicht mehr da – bitte neu laden.');
				const { offer, term } = found;
				const listId = raw(form, 'listId');
				const open = await shopping.listItems(a.familyId, listId).catch(() => []);
				const aliases = await offerAliasesFor(
					a.familyId,
					open.map((i) => i.name)
				);
				const { name } = await shopping.addOfferItem({
					familyId: a.familyId,
					listId,
					itemId: raw(form, 'id') || null,
					offer: {
						name: [offer.brand, offer.name].filter(Boolean).join(' '),
						quantity: offer.size,
						store: offer.retailer,
						cents: offer.price,
						validTo: offer.validTo,
						term
					},
					matches: (itemName) => offerFits(itemName, aliases.get(itemName) ?? [], offer),
					memberId: a.memberId
				});
				return { added: name, store: offer.retailer };
			}),

		dropOffer: (event: RequestEvent) =>
			run(event, async (a, form) => {
				const ok = await shopping.dropOffer(a.familyId, raw(form, 'id'));
				if (!ok) throw new FormError('Artikel nicht gefunden.');
			}),

		remove: (event: RequestEvent) =>
			run(event, async (a, form) => {
				await shopping.deleteItem(a.familyId, raw(form, 'id'));
			}),

		/** Nachkauf-Vorschlag „Nicht jetzt“ */
		snoozeRestock: (event: RequestEvent) =>
			run(event, async (a, form) => {
				await shopping.snoozeRestock(a.familyId, raw(form, 'key'), Number(raw(form, 'days')) || 7);
			}),

		clearChecked: (event: RequestEvent) =>
			run(event, async (a, form) => {
				const cleared = await shopping.clearChecked(a.familyId, raw(form, 'listId'));
				return { cleared };
			}),

		createList: (event: RequestEvent) =>
			run(event, async (a, form) => {
				requireManage(a);
				const input = listForm(form);
				const list = await shopping.createList(a.familyId, input.name, input.icon);
				return { createdList: list.id };
			}),

		updateList: (event: RequestEvent) =>
			run(event, async (a, form) => {
				requireManage(a);
				const input = listForm(form);
				if (!(await shopping.updateList(a.familyId, raw(form, 'listId'), input))) {
					throw new FormError('Liste nicht gefunden.');
				}
				return { updatedList: true };
			}),

		/** Kategorie in der Gang-Reihenfolge nach oben/unten schieben. */
		moveCategory: (event: RequestEvent) =>
			run(event, async (a, form) => {
				requireManage(a);
				const list = await shopping.getList(a.familyId, raw(form, 'listId'));
				if (!list) throw new FormError('Liste nicht gefunden.');
				const order = normalizeOrder(list.categoryOrder);
				const index = order.indexOf(raw(form, 'category') as (typeof CATEGORY_KEYS)[number]);
				const target = index + (raw(form, 'direction') === 'up' ? -1 : 1);
				if (index < 0 || target < 0 || target >= order.length) return { moved: false };
				[order[index], order[target]] = [order[target], order[index]];
				await shopping.updateList(a.familyId, list.id, { categoryOrder: order });
				return { moved: true };
			}),

		resetOrder: (event: RequestEvent) =>
			run(event, async (a, form) => {
				requireManage(a);
				await shopping.updateList(a.familyId, raw(form, 'listId'), {
					categoryOrder: [...CATEGORY_KEYS]
				});
			}),

		deleteList: (event: RequestEvent) =>
			run(event, async (a, form) => {
				requireManage(a);
				await shopping.deleteList(a.familyId, raw(form, 'listId'));
				return { deletedList: true };
			})
	};
}

/** Lädt Listen, gewählte Liste, Artikel und Vorschläge. */
type ShoppingFamily = Pick<Family, 'id' | 'timezone' | 'offersZip' | 'offersRetailers'>;

/** Von einem Kind auf die Liste gesetzt: „Wunsch von Ben“ (beim Picnic-Füllen extra bestätigen) */
export function withWish<T extends { addedByMemberId: string | null }>(
	item: T,
	people: { id: string; role: string; displayName: string }[]
): Omit<T, 'addedByMemberId'> & { wishBy: string | null } {
	const { addedByMemberId, ...rest } = item;
	const by = people.find((p) => p.id === addedByMemberId);
	return { ...rest, wishBy: by?.role === 'child' ? by.displayName : null };
}

export async function loadShopping(
	family: ShoppingFamily,
	selected: string | null,
	viewer: Viewer
) {
	const familyId = family.id;
	const lists = await shopping.listLists(familyId);
	const current =
		(selected && (await shopping.getList(familyId, selected))) ||
		(await shopping.getList(familyId, lists[0].id));
	if (!current) error(404, 'Liste nicht gefunden.');
	const today = todayFor(family);
	const [allItems, suggestions, restock, pantry, picnic, people] = await Promise.all([
		shopping.listItems(familyId, current.id),
		shopping.suggestions(familyId, current.id),
		shopping.restockSuggestions(familyId, family.timezone),
		listPantry(familyId),
		getPicnicAccount(familyId),
		listFamilyMembers(familyId)
	]);
	// „Geheim vor …“: wer es nicht sehen soll, bekommt den Artikel gar nicht erst
	const items = allItems.filter((i) => canSee(i, viewer)).map((i) => withWish(i, people));
	const restockKeys = new Set(restock.map((r) => r.key));
	const picnicReady = !!picnic && !picnic.pending2fa && !picnic.lastError;
	// Andere Namen für die Suche bei Picnic: zeigen und fehlende im Hintergrund ergänzen
	const aliases =
		picnic || family.offersZip
			? await aliasesFor(
					familyId,
					items.map((i) => i.name)
				)
			: null;
	if (picnicReady || family.offersZip) queueAliases(familyId);
	return {
		lists,
		list: {
			id: current.id,
			name: current.name,
			icon: current.icon,
			categoryOrder: current.categoryOrder
		},
		items,
		// Was gerade als „wieder fällig“ dasteht, nicht noch einmal unter „Oft gekauft“
		suggestions: suggestions.filter((sug) => !restockKeys.has(sug.key)),
		restock,
		timeZone: family.timezone,
		pantrySoon: expiringSoon(pantry, today, PANTRY_SOON_DAYS).length,
		aliases: aliases
			? Object.fromEntries(
					[...aliases].map(([key, a]) => [key, { terms: a.terms, source: a.source }])
				)
			: null,
		picnic: {
			connected: !!picnic,
			ready: picnicReady,
			delivery: picnic ? picnicDelivery(familyId) : null
		},
		...(await pricing(family, items, picnicReady))
	};
}

/** Angebote und Preise für die offenen Artikel */
async function pricing(
	family: ShoppingFamily,
	items: {
		id: string;
		name: string;
		quantity: string | null;
		checked: boolean;
		offerPriceCents: number | null;
		offerPack: string | null;
	}[],
	picnicReady: boolean
) {
	const open = items.filter((i) => !i.checked);
	const picnic = picnicReady
		? await picnicPrices(
				family.id,
				open.map((i) => i.name)
			)
		: { byName: new Map<string, PicnicPrice>(), loading: false };
	const today = todayFor(family);
	const wanted = open.filter((i) => i.offerPriceCents === null).map((i) => i.name);
	const aliases = family.offersZip
		? await offerAliasesFor(family.id, wanted)
		: new Map<string, string[]>();
	const { byName, loading } = offersForItems(family, wanted, aliases);
	const own = await shopping.ownPrices(
		family.id,
		open.map((i) => i.name)
	);
	const prices: Record<
		string,
		ItemPrice & { offer: OfferHint | null; picnic: { name: string; pack: string | null } | null }
	> = {};
	const all: (ItemPrice | null)[] = [];
	for (const item of open) {
		const offer =
			item.offerPriceCents === null
				? bestOffer(item.name, byName.get(item.name) ?? [], {
						day: today,
						retailers: family.offersRetailers,
						aliases: aliases.get(item.name)
					})
				: null;
		const fromPicnic = picnic.byName.get(item.name) ?? null;
		const price = priceItem(item, {
			picnic: fromPicnic ? { cents: fromPicnic.cents, pack: fromPicnic.pack } : null,
			offer,
			taken:
				item.offerPriceCents !== null
					? { cents: item.offerPriceCents, pack: item.offerPack }
					: null,
			own: own.get(itemKey(item.name)) ?? null
		});
		all.push(price);
		if (price) {
			prices[item.id] = {
				...price,
				picnic: fromPicnic ? { name: fromPicnic.name, pack: fromPicnic.pack } : null,
				offer: offer
					? {
							id: offer.id,
							retailer: offer.retailer,
							name: offer.name,
							brand: offer.brand,
							price: offer.price,
							oldPrice: offer.oldPrice,
							size: offer.size,
							validTo: offer.validTo,
							url: offer.url
						}
					: null
			};
		}
	}
	return {
		prices,
		total: priceTotal(all),
		offers: { enabled: !!family.offersZip, loading, today },
		picnicPrices: { enabled: picnicReady, loading: picnic.loading }
	};
}
