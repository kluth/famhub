import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import * as shopping from '#lib/server/shopping.js';
import {
	PICNIC_MAX_ITEMS,
	connectPicnic,
	disconnectPicnic,
	fillPicnicCart,
	getPicnicAccount,
	picnicDelivery,
	picnicMatches,
	picnicStatus,
	resendPicnicCode,
	searchedProduct,
	verifyPicnic,
	type PicnicPick
} from '#lib/server/picnic.js';
import { liveKey } from '#lib/live-topics.js';
import { todayFor } from '#lib/server/today.js';
import { fillAliases } from '#lib/server/shopping-aliases.js';
import { aiConfigured } from '#lib/server/ai/access.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { withWish } from '#lib/server/shopping-actions.js';
import { basketView, deliveryToCheck, reconcileDelivery } from '#lib/server/picnic-basket.js';
import { deliveryPlan } from '#lib/server/delivery-plan.js';

/** So lange wartet die Suche höchstens auf die KI (danach mit Regeln; die KI arbeitet weiter) */
const ALIAS_WAIT_MS = 20_000;

function requireParent(event: Parameters<typeof requireFamilyMember>[0]) {
	const ctx = requireFamilyMember(event);
	if (ctx.member.role !== 'parent') error(403, 'Bei Picnic bestellen nur Eltern.');
	return ctx;
}

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('shopping'));
	if (member.role !== 'parent') return { allowed: false as const };
	const account = await getPicnicAccount(family.id);
	const status = picnicStatus(account);
	const ready = !!status && !status.pending2fa && !status.lastError;
	const lists = await shopping.listLists(family.id);
	const wanted = event.url.searchParams.get('list');
	const list = lists.find((l) => l.id === wanted) ?? lists[0];
	const people = await listFamilyMembers(family.id);
	const items = ready
		? (await shopping.listItems(family.id, list.id))
				.filter((i) => !i.checked)
				.map((i) => withWish(i, people))
		: [];
	const fail = (e: unknown) =>
		e instanceof FormError ? e.message : 'Picnic hat gerade nicht geantwortet.';
	return {
		allowed: true as const,
		today: todayFor(family),
		timeZone: family.timezone,
		status,
		lists: lists.map((l) => ({ id: l.id, name: l.name, icon: l.icon, openCount: l.openCount })),
		list: { id: list.id, name: list.name },
		items: items.map((i) => ({ id: i.id, name: i.name, quantity: i.quantity, wishBy: i.wishBy })),
		delivery: ready ? picnicDelivery(family.id) : null,
		// Nachgereicht wie die Suche: der Korb jetzt und die letzte Lieferung zum Abgleich
		basket: ready
			? basketView(family.id)
					.then((b) => ({ basket: b, error: null }))
					.catch((e: unknown) => ({ basket: null, error: fail(e) }))
			: null,
		check: ready ? deliveryToCheck(family.id).catch(() => null) : null,
		// Lieferfenster, Feiertage, „reicht das?“
		plan: ready ? deliveryPlan(family).catch(() => null) : null,
		// Wird nachgereicht: Die Seite steht sofort, die Suche bei Picnic dauert etwas
		matches: ready
			? (aiConfigured(family)
					? fillAliases(
							family.id,
							account!.country,
							items.map((i) => i.name),
							ALIAS_WAIT_MS
						).catch(() => undefined)
					: Promise.resolve()
				)
					.then(() => picnicMatches(family.id, items))
					.then((rows) => ({ rows, error: null }))
					.catch((e: unknown) => ({
						rows: [],
						error: e instanceof FormError ? e.message : 'Picnic hat gerade nicht geantwortet.'
					}))
			: null
	};
};

export const actions: Actions = {
	connect: async (event) => {
		const form = await event.request.formData();
		try {
			const { family } = requireParent(event);
			const { needsCode } = await connectPicnic({
				familyId: family.id,
				email: raw(form, 'email'),
				password: raw(form, 'password'),
				country: raw(form, 'country')
			});
			return { connected: !needsCode, needsCode };
		} catch (e) {
			return formFail(e);
		}
	},

	verify: async (event) => {
		const form = await event.request.formData();
		try {
			const { family } = requireParent(event);
			await verifyPicnic(family.id, raw(form, 'code'));
			return { connected: true };
		} catch (e) {
			return formFail(e);
		}
	},

	resend: async (event) => {
		try {
			const { family } = requireParent(event);
			await resendPicnicCode(family.id);
			return { resent: true };
		} catch (e) {
			return formFail(e);
		}
	},

	disconnect: async (event) => {
		try {
			const { family } = requireParent(event);
			await disconnectPicnic(family.id);
			return { disconnected: true };
		} catch (e) {
			return formFail(e);
		}
	},

	/** Gewählte Produkte in den Picnic-Warenkorb legen */
	fill: async (event) => {
		const form = await event.request.formData();
		try {
			const { family } = requireParent(event);
			const account = await getPicnicAccount(family.id);
			const listId = raw(form, 'listId');
			const people = await listFamilyMembers(family.id);
			const open = (await shopping.listItems(family.id, listId))
				.filter((i) => !i.checked)
				.map((i) => withWish(i, people));
			const chosen = open
				// Kinderwünsche nur, wenn sie ausdrücklich mit sollen
				.filter((item) => !item.wishBy || raw(form, `wish:${item.id}`) === 'on')
				.map((item) => ({ item, productId: raw(form, `pick:${item.id}`) }))
				.filter((c) => c.productId)
				.slice(0, PICNIC_MAX_ITEMS);
			if (!chosen.length) throw new FormError('Bitte mindestens einen Artikel auswählen.');
			// Produktdaten nicht vom Formular übernehmen, sondern aus der eigenen Suche
			const matches = await picnicMatches(
				family.id,
				chosen.map((c) => c.item)
			);
			const picks: (PicnicPick & { itemId: string })[] = [];
			for (const { item, productId } of chosen) {
				// Hat die KI inzwischen andere Namen geliefert, kann die Liste anders aussehen:
				// dann zählt, was eine eigene Suche vorhin gefunden hat
				const product =
					matches.find((m) => m.itemId === item.id)?.options.find((o) => o.id === productId) ??
					(account ? searchedProduct(account.country, productId) : null);
				if (!product) continue;
				picks.push({
					itemId: item.id,
					name: item.name,
					count: Number(raw(form, `count:${item.id}`)) || 1,
					product
				});
			}
			const result = await fillPicnicCart(family.id, picks);
			if (raw(form, 'checkOff') === 'on') {
				const done = [...result.added, ...result.skipped];
				for (const pick of picks.filter((p) => done.includes(p.name))) {
					await shopping.setChecked(family.id, pick.itemId, true);
				}
			}
			return { filled: result };
		} catch (e) {
			return formFail(e);
		}
	},
	check: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = requireParent(event);
			const deliveryId = raw(form, 'deliveryId');
			const ids = form
				.getAll('productId')
				.map(String)
				.slice(0, PICNIC_MAX_ITEMS * 2);
			const result = await reconcileDelivery(
				family,
				member.id,
				deliveryId,
				ids.map((productId) => ({
					productId,
					missing: raw(form, `missing:${productId}`) === 'on',
					expiresOn: raw(form, `expires:${productId}`) || null
				}))
			);
			return { checked: result };
		} catch (e) {
			return formFail(e);
		}
	}
};
