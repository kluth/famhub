import { and, asc, desc, eq, gt, gte, inArray, lt, sql } from 'drizzle-orm';
import { canSee } from '#lib/presence.js';
import type { Viewer } from '#lib/calendar/filters.js';
import { db } from './db/index.js';
import {
	restockSnoozes,
	staples,
	shoppingCatalog,
	shoppingItems,
	shoppingLists,
	shoppingPurchases,
	type ShoppingItem
} from './db/schema.js';
import { publish } from './events.js';
import { FormError } from './validation.js';
import {
	DEFAULT_CATEGORY,
	isCategory,
	normalizeOrder,
	type CategoryKey
} from '#lib/shopping/categories.js';
import { guessCategoryFromDictionary } from '#lib/shopping/dictionary.js';
import { itemKey, parseItemInput } from '#lib/shopping/parse.js';
import { addQuantities } from '#lib/recipes/quantity.js';
import { restockDue, type RestockSuggestion } from '#lib/shopping/restock.js';
import { tzOffsetMs } from '#lib/time.js';
import { sameStaple } from '#lib/stock.js';

const MAX_ITEM_LENGTH = 80;
const MAX_LISTS = 12;

function isUuid(value: string) {
	return /^[0-9a-f-]{36}$/i.test(value);
}

/** Legt beim ersten Aufruf Standardlisten an. */
export async function ensureLists(familyId: string) {
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(shoppingLists)
		.where(eq(shoppingLists.familyId, familyId));
	if (count > 0) return;
	await db.insert(shoppingLists).values([
		{ familyId, name: 'Supermarkt', icon: '🛒', position: 0 },
		{
			familyId,
			name: 'Drogerie',
			icon: '🧴',
			position: 1,
			categoryOrder: ['drogerie', 'haushalt', 'baby_tier']
		}
	]);
}

export async function listLists(familyId: string) {
	await ensureLists(familyId);
	return db
		.select({
			id: shoppingLists.id,
			name: shoppingLists.name,
			icon: shoppingLists.icon,
			openCount: sql<number>`(select count(*)::int from shopping_items si where si.list_id = "shopping_lists"."id" and not si.checked)`
		})
		.from(shoppingLists)
		.where(eq(shoppingLists.familyId, familyId))
		.orderBy(asc(shoppingLists.position), asc(shoppingLists.createdAt));
}

export async function getList(familyId: string, listId: string) {
	if (!isUuid(listId)) return null;
	const [list] = await db
		.select()
		.from(shoppingLists)
		.where(and(eq(shoppingLists.id, listId), eq(shoppingLists.familyId, familyId)));
	return list ? { ...list, categoryOrder: normalizeOrder(list.categoryOrder) } : null;
}

export async function listItems(familyId: string, listId: string) {
	return db
		.select({
			id: shoppingItems.id,
			name: shoppingItems.name,
			quantity: shoppingItems.quantity,
			category: shoppingItems.category,
			checked: shoppingItems.checked,
			checkedAt: shoppingItems.checkedAt,
			offerStore: shoppingItems.offerStore,
			offerPriceCents: shoppingItems.offerPriceCents,
			offerPack: shoppingItems.offerPack,
			offerValidTo: shoppingItems.offerValidTo,
			hiddenFrom: shoppingItems.hiddenFrom,
			addedByMemberId: shoppingItems.addedByMemberId,
			createdAt: shoppingItems.createdAt
		})
		.from(shoppingItems)
		.where(and(eq(shoppingItems.listId, listId), eq(shoppingItems.familyId, familyId)))
		.orderBy(asc(shoppingItems.createdAt));
}

/** Für die Kachel am Tablet: die ersten offenen Artikel aller Listen */
export async function openPreview(familyId: string, limit = 4, viewer?: Viewer) {
	const rows = await db
		.select({ name: shoppingItems.name, hiddenFrom: shoppingItems.hiddenFrom })
		.from(shoppingItems)
		.where(and(eq(shoppingItems.familyId, familyId), eq(shoppingItems.checked, false)))
		.orderBy(asc(shoppingItems.createdAt))
		.limit(viewer ? limit + 20 : limit);
	return rows
		.filter((r) => !viewer || canSee(r, viewer))
		.slice(0, limit)
		.map((r) => r.name);
}

/** Vorschläge: häufig gekaufte Artikel, die nicht schon offen auf der Liste stehen. */
export async function suggestions(familyId: string, listId: string, limit = 40) {
	const open = await db
		.select({ name: shoppingItems.name })
		.from(shoppingItems)
		.where(and(eq(shoppingItems.listId, listId), eq(shoppingItems.checked, false)));
	const openKeys = new Set(open.map((o) => itemKey(o.name)));
	const rows = await db
		.select({
			key: shoppingCatalog.key,
			name: shoppingCatalog.name,
			category: shoppingCatalog.category
		})
		.from(shoppingCatalog)
		.where(eq(shoppingCatalog.familyId, familyId))
		.orderBy(desc(shoppingCatalog.timesUsed), desc(shoppingCatalog.lastUsedAt))
		.limit(limit + openKeys.size);
	return rows.filter((r) => !openKeys.has(r.key)).slice(0, limit);
}

/** Am häufigsten gekaufte Artikel der Familie */
export async function topCatalog(familyId: string, limit = 12) {
	return db
		.select({ name: shoppingCatalog.name })
		.from(shoppingCatalog)
		.where(and(eq(shoppingCatalog.familyId, familyId), sql`${shoppingCatalog.timesUsed} > 0`))
		.orderBy(desc(shoppingCatalog.timesUsed), desc(shoppingCatalog.lastUsedAt))
		.limit(limit);
}

/** Kategorie: gelernter Katalog der Familie → Grundwortschatz → Sonstiges. */
export async function guessCategory(familyId: string, name: string): Promise<CategoryKey> {
	const [known] = await db
		.select({ category: shoppingCatalog.category })
		.from(shoppingCatalog)
		.where(and(eq(shoppingCatalog.familyId, familyId), eq(shoppingCatalog.key, itemKey(name))));
	if (known && isCategory(known.category)) return known.category;
	return guessCategoryFromDictionary(name) ?? DEFAULT_CATEGORY;
}

async function learn(familyId: string, name: string, category: CategoryKey, used: boolean) {
	await db
		.insert(shoppingCatalog)
		.values({ familyId, key: itemKey(name), name, category, timesUsed: used ? 1 : 0 })
		.onConflictDoUpdate({
			target: [shoppingCatalog.familyId, shoppingCatalog.key],
			set: {
				category,
				name,
				lastUsedAt: new Date(),
				...(used ? { timesUsed: sql`${shoppingCatalog.timesUsed} + 1` } : {})
			}
		});
}

export async function addItem(opts: {
	familyId: string;
	listId: string;
	input: string;
	memberId: string | null;
}): Promise<{ item: ShoppingItem; merged: boolean }> {
	const list = await getList(opts.familyId, opts.listId);
	if (!list) throw new FormError('Liste nicht gefunden.');
	const raw = opts.input.trim();
	if (!raw) throw new FormError('Bitte einen Artikel eingeben.');
	if (raw.length > MAX_ITEM_LENGTH) throw new FormError(`Höchstens ${MAX_ITEM_LENGTH} Zeichen.`);

	const { name, quantity } = parseItemInput(raw);
	const key = itemKey(name);

	// Steht der Artikel schon offen auf der Liste? Dann zusammenführen statt doppelt.
	const open = await db
		.select()
		.from(shoppingItems)
		.where(and(eq(shoppingItems.listId, list.id), eq(shoppingItems.checked, false)));
	const existing = open.find((i) => itemKey(i.name) === key);
	if (existing) {
		if (quantity && quantity !== existing.quantity) {
			await db.update(shoppingItems).set({ quantity }).where(eq(shoppingItems.id, existing.id));
			existing.quantity = quantity;
			publish(opts.familyId, 'shopping');
		}
		return { item: existing, merged: true };
	}

	const category = await guessCategory(opts.familyId, name);
	const [item] = await db
		.insert(shoppingItems)
		.values({
			familyId: opts.familyId,
			listId: list.id,
			name,
			quantity,
			category,
			addedByMemberId: opts.memberId
		})
		.returning();
	await learn(opts.familyId, name, category, true);
	publish(opts.familyId, 'shopping');
	return { item, merged: false };
}

/**
 * Zutaten aus einem Rezept auf eine Liste setzen. Steht etwas schon offen drauf, werden die
 * Mengen zusammengerechnet (200 g + 300 g = 500 g) statt ersetzt.
 */
export async function addRecipeItems(opts: {
	familyId: string;
	listId: string;
	items: { name: string; quantity: string | null }[];
	memberId: string | null;
}): Promise<{ added: number; merged: number }> {
	const list = await getList(opts.familyId, opts.listId);
	if (!list) throw new FormError('Liste nicht gefunden.', 'listId');
	const open = await db
		.select()
		.from(shoppingItems)
		.where(and(eq(shoppingItems.listId, list.id), eq(shoppingItems.checked, false)));
	const byKey = new Map(open.map((i) => [itemKey(i.name), i]));
	let added = 0;
	let merged = 0;
	for (const raw of opts.items) {
		const name = raw.name.trim().slice(0, MAX_ITEM_LENGTH);
		if (!name) continue;
		const quantity = raw.quantity?.slice(0, 60) || null;
		const existing = byKey.get(itemKey(name));
		if (existing) {
			const sum = addQuantities(existing.quantity, quantity);
			if (sum !== existing.quantity) {
				await db
					.update(shoppingItems)
					.set({ quantity: sum })
					.where(eq(shoppingItems.id, existing.id));
				existing.quantity = sum;
			}
			merged++;
			continue;
		}
		const category = await guessCategory(opts.familyId, name);
		const [item] = await db
			.insert(shoppingItems)
			.values({
				familyId: opts.familyId,
				listId: list.id,
				name,
				quantity,
				category,
				addedByMemberId: opts.memberId
			})
			.returning();
		byKey.set(itemKey(name), item);
		await learn(opts.familyId, name, category, true);
		added++;
	}
	if (added + merged > 0) publish(opts.familyId, 'shopping');
	return { added, merged };
}

async function getItem(familyId: string, itemId: string) {
	if (!isUuid(itemId)) return null;
	const [item] = await db
		.select()
		.from(shoppingItems)
		.where(and(eq(shoppingItems.id, itemId), eq(shoppingItems.familyId, familyId)));
	return item ?? null;
}

export async function setChecked(familyId: string, itemId: string, checked: boolean) {
	const item = await getItem(familyId, itemId);
	if (!item) return false;
	if (item.checked === checked) return true;
	await db
		.update(shoppingItems)
		.set({ checked, checkedAt: checked ? new Date() : null })
		.where(eq(shoppingItems.id, item.id));
	// Kauftag merken (für den Nachkauf-Rhythmus); versehentlich abgehakt → wieder vergessen
	if (checked) {
		await db
			.insert(shoppingPurchases)
			.values({ familyId, key: itemKey(item.name), name: item.name, itemId: item.id });
	} else {
		await db.delete(shoppingPurchases).where(eq(shoppingPurchases.itemId, item.id));
	}
	// Grundvorrat gekauft: wieder voll
	if (checked) await stapleBought(familyId, item.name);
	// Im Angebot gekauft: Preis fürs nächste Mal merken
	if (checked && item.offerPriceCents !== null) {
		// Der Preis gilt für die Packung des Angebots, nicht für die Menge auf der Liste
		await setOwnPrice(familyId, item.name, item.offerPriceCents, item.offerPack ?? item.quantity);
	}
	publish(familyId, 'shopping');
	return true;
}

/** Auf der Liste abgehakt: passender Grundvorrat (P9) ist wieder voll */
async function stapleBought(familyId: string, itemName: string) {
	const rows = await db
		.select({ id: staples.id, name: staples.name, level: staples.level, count: staples.count })
		.from(staples)
		.where(eq(staples.familyId, familyId));
	const hit = rows.find((s) => sameStaple(s.name, itemName));
	if (!hit || (hit.level === 'full' && hit.count === null)) return;
	await db
		.update(staples)
		.set({ level: 'full', count: null, updatedAt: new Date() })
		.where(eq(staples.id, hit.id));
}

/** Selbst bezahlte Preise (Katalog) zu Artikelnamen */
export async function ownPrices(familyId: string, names: string[]) {
	const keys = [...new Set(names.map(itemKey))];
	if (!keys.length) return new Map<string, { cents: number; quantity: string | null }>();
	const rows = await db
		.select({
			key: shoppingCatalog.key,
			cents: shoppingCatalog.priceCents,
			quantity: shoppingCatalog.priceQuantity
		})
		.from(shoppingCatalog)
		.where(and(eq(shoppingCatalog.familyId, familyId), inArray(shoppingCatalog.key, keys)));
	return new Map(
		rows
			.filter((r): r is typeof r & { cents: number } => r.cents !== null)
			.map((r) => [r.key, { cents: r.cents, quantity: r.quantity }])
	);
}

/** Bezahlten Preis für einen Artikel merken (null = vergessen) */
export async function setOwnPrice(
	familyId: string,
	name: string,
	cents: number | null,
	quantity: string | null
) {
	await db
		.update(shoppingCatalog)
		.set({
			priceCents: cents,
			priceQuantity: cents === null ? null : quantity,
			priceAt: cents === null ? null : new Date()
		})
		.where(and(eq(shoppingCatalog.familyId, familyId), eq(shoppingCatalog.key, itemKey(name))));
}

export type TakenOffer = {
	name: string;
	quantity: string | null;
	store: string;
	cents: number;
	validTo: string | null;
	/** Suchbegriff, falls der Produktname keine Kategorie verrät */
	term: string | null;
};

/**
 * Angebot auf die Liste: steht ein passender Artikel schon offen drauf, bekommt
 * er Markt und Preis dazu; sonst kommt das Produkt neu auf die Liste.
 */
export async function addOfferItem(opts: {
	familyId: string;
	listId: string;
	offer: TakenOffer;
	/** Offener Artikel, an den das Angebot soll (sonst wird einer gesucht oder angelegt) */
	itemId?: string | null;
	matches: (itemName: string) => boolean;
	memberId: string | null;
}): Promise<{ name: string; attached: boolean }> {
	const list = await getList(opts.familyId, opts.listId);
	if (!list) throw new FormError('Liste nicht gefunden.', 'listId');
	const set = {
		offerStore: opts.offer.store.slice(0, 40),
		offerPriceCents: opts.offer.cents,
		offerPack: opts.offer.quantity?.slice(0, 30) ?? null,
		offerValidTo: opts.offer.validTo?.slice(0, 10) ?? null
	};
	const open = await db
		.select({ id: shoppingItems.id, name: shoppingItems.name })
		.from(shoppingItems)
		.where(
			and(
				eq(shoppingItems.familyId, opts.familyId),
				eq(shoppingItems.listId, list.id),
				eq(shoppingItems.checked, false)
			)
		);
	const target = opts.itemId
		? open.find((i) => i.id === opts.itemId)
		: open.find((i) => itemKey(i.name) === itemKey(opts.offer.name) || opts.matches(i.name));
	if (opts.itemId && !target) throw new FormError('Artikel nicht gefunden.');
	if (target) {
		await db.update(shoppingItems).set(set).where(eq(shoppingItems.id, target.id));
		publish(opts.familyId, 'shopping');
		return { name: target.name, attached: true };
	}
	const name = opts.offer.name.slice(0, MAX_ITEM_LENGTH);
	let category = await guessCategory(opts.familyId, name);
	if (category === DEFAULT_CATEGORY && opts.offer.term) {
		category = await guessCategory(opts.familyId, opts.offer.term);
	}
	await db.insert(shoppingItems).values({
		familyId: opts.familyId,
		listId: list.id,
		name,
		quantity: opts.offer.quantity?.slice(0, 30) ?? null,
		category,
		addedByMemberId: opts.memberId,
		...set
	});
	await learn(opts.familyId, name, category, true);
	publish(opts.familyId, 'shopping');
	return { name, attached: false };
}

/** Angebot vom Artikel wieder lösen */
export async function dropOffer(familyId: string, itemId: string) {
	const item = await getItem(familyId, itemId);
	if (!item) return false;
	await db
		.update(shoppingItems)
		.set({ offerStore: null, offerPriceCents: null, offerPack: null, offerValidTo: null })
		.where(eq(shoppingItems.id, item.id));
	publish(familyId, 'shopping');
	return true;
}

/** Artikel bearbeiten; eine geänderte Kategorie wird für die Zukunft gelernt. */
export async function updateItem(
	familyId: string,
	itemId: string,
	input: {
		name: string;
		quantity: string | null;
		category: string;
		price?: number | null;
		hiddenFrom?: string[];
	}
) {
	const item = await getItem(familyId, itemId);
	if (!item) return false;
	const name = input.name.trim();
	if (!name || name.length > MAX_ITEM_LENGTH) throw new FormError('Ungültiger Artikelname.');
	if (!isCategory(input.category)) throw new FormError('Unbekannte Kategorie.');
	const quantity = input.quantity?.trim().slice(0, 30) || null;
	await db
		.update(shoppingItems)
		.set({
			name,
			quantity,
			category: input.category,
			...(input.hiddenFrom ? { hiddenFrom: input.hiddenFrom } : {})
		})
		.where(eq(shoppingItems.id, item.id));
	await learn(familyId, name, input.category, false);
	if (input.price !== undefined) await setOwnPrice(familyId, name, input.price, quantity);
	publish(familyId, 'shopping');
	return true;
}

export async function deleteItem(familyId: string, itemId: string) {
	const item = await getItem(familyId, itemId);
	if (!item) return false;
	await db.delete(shoppingItems).where(eq(shoppingItems.id, item.id));
	publish(familyId, 'shopping');
	return true;
}

/** Abgehakte Artikel einer Liste entfernen („Einkauf erledigt“). */
export async function clearChecked(familyId: string, listId: string) {
	const deleted = await db
		.delete(shoppingItems)
		.where(
			and(
				eq(shoppingItems.familyId, familyId),
				eq(shoppingItems.listId, listId),
				eq(shoppingItems.checked, true)
			)
		)
		.returning({ id: shoppingItems.id });
	if (deleted.length) publish(familyId, 'shopping');
	return deleted.length;
}

export async function createList(familyId: string, name: string, icon: string) {
	const lists = await listLists(familyId);
	if (lists.length >= MAX_LISTS) throw new FormError(`Höchstens ${MAX_LISTS} Listen.`);
	const [list] = await db
		.insert(shoppingLists)
		.values({ familyId, name, icon, position: lists.length })
		.returning();
	publish(familyId, 'shopping');
	return list;
}

export async function updateList(
	familyId: string,
	listId: string,
	data: { name?: string; icon?: string; categoryOrder?: string[] }
) {
	const list = await getList(familyId, listId);
	if (!list) return false;
	await db
		.update(shoppingLists)
		.set({
			...(data.name ? { name: data.name } : {}),
			...(data.icon ? { icon: data.icon } : {}),
			...(data.categoryOrder ? { categoryOrder: normalizeOrder(data.categoryOrder) } : {})
		})
		.where(eq(shoppingLists.id, list.id));
	publish(familyId, 'shopping');
	return true;
}

export async function deleteList(familyId: string, listId: string) {
	const lists = await listLists(familyId);
	if (lists.length <= 1) throw new FormError('Die letzte Liste kann nicht gelöscht werden.');
	const deleted = await db
		.delete(shoppingLists)
		.where(and(eq(shoppingLists.id, listId), eq(shoppingLists.familyId, familyId)))
		.returning({ id: shoppingLists.id });
	if (deleted.length) publish(familyId, 'shopping');
	return deleted.length === 1;
}

/** Offene Artikel aller Listen zählen (für die Übersicht). */
export async function openItemCounts(familyId: string, listIds: string[]) {
	if (!listIds.length) return 0;
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(shoppingItems)
		.where(
			and(
				eq(shoppingItems.familyId, familyId),
				inArray(shoppingItems.listId, listIds),
				eq(shoppingItems.checked, false)
			)
		);
	return count;
}

/** So lange zurück zählen Käufe für den Rhythmus */
/** Gut ein Jahr: auch Saisonartikel vom letzten Jahr (JA-20) */
const PURCHASE_HISTORY_DAYS = 400;

/** Was laut Kaufrhythmus wieder fällig ist und noch nicht offen auf der Liste steht */
export async function restockSuggestions(
	familyId: string,
	timeZone: string,
	now = new Date()
): Promise<RestockSuggestion[]> {
	const since = new Date(now.getTime() - PURCHASE_HISTORY_DAYS * 86_400_000);
	const [rows, open, snoozed] = await Promise.all([
		db
			.select({
				key: shoppingPurchases.key,
				name: shoppingPurchases.name,
				boughtAt: shoppingPurchases.boughtAt
			})
			.from(shoppingPurchases)
			.where(and(eq(shoppingPurchases.familyId, familyId), gte(shoppingPurchases.boughtAt, since)))
			.orderBy(asc(shoppingPurchases.boughtAt)),
		db
			.select({ name: shoppingItems.name })
			.from(shoppingItems)
			.where(and(eq(shoppingItems.familyId, familyId), eq(shoppingItems.checked, false))),
		db
			.select({ key: restockSnoozes.key })
			.from(restockSnoozes)
			.where(and(eq(restockSnoozes.familyId, familyId), gt(restockSnoozes.until, now)))
	]);
	const byKey = new Map<string, { key: string; name: string; boughtAt: Date[] }>();
	for (const r of rows) {
		const entry = byKey.get(r.key) ?? { key: r.key, name: r.name, boughtAt: [] };
		entry.name = r.name; // der zuletzt gekaufte Name
		entry.boughtAt.push(r.boughtAt);
		byKey.set(r.key, entry);
	}
	const skip = new Set([...open.map((o) => itemKey(o.name)), ...snoozed.map((s) => s.key)]);
	return restockDue([...byKey.values()], { now, offsetMs: tzOffsetMs(now, timeZone), skip });
}

/** „Nicht jetzt“: einen Vorschlag für eine Weile ausblenden */
export async function snoozeRestock(familyId: string, key: string, days: number, now = new Date()) {
	if (!key || key.length > 200) throw new FormError('Artikel nicht gefunden.');
	const until = new Date(now.getTime() + Math.min(200, Math.max(1, Math.round(days))) * 86_400_000);
	await db
		.insert(restockSnoozes)
		.values({ familyId, key, until })
		.onConflictDoUpdate({ target: [restockSnoozes.familyId, restockSnoozes.key], set: { until } });
	await db
		.delete(restockSnoozes)
		.where(and(eq(restockSnoozes.familyId, familyId), lt(restockSnoozes.until, now)));
	publish(familyId, 'shopping');
}

/** Alte Kauftage aufräumen (Wartung) */
export async function prunePurchases(now = new Date()) {
	const before = new Date(now.getTime() - PURCHASE_HISTORY_DAYS * 86_400_000);
	await db.delete(shoppingPurchases).where(lt(shoppingPurchases.boughtAt, before));
	await db.delete(restockSnoozes).where(lt(restockSnoozes.until, now));
}
