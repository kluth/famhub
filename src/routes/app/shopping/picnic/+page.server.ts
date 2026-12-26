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
	const items = ready
		? (await shopping.listItems(family.id, list.id)).filter((i) => !i.checked)
		: [];
	return {
		allowed: true as const,
		today: todayFor(family),
		timeZone: family.timezone,
		status,
		lists: lists.map((l) => ({ id: l.id, name: l.name, icon: l.icon, openCount: l.openCount })),
		list: { id: list.id, name: list.name },
		items: items.map((i) => ({ id: i.id, name: i.name, quantity: i.quantity })),
		delivery: ready ? picnicDelivery(family.id) : null,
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
			const open = (await shopping.listItems(family.id, listId)).filter((i) => !i.checked);
			const chosen = open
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
				for (const pick of picks.filter((p) => result.added.includes(p.name))) {
					await shopping.setChecked(family.id, pick.itemId, true);
				}
			}
			return { filled: result };
		} catch (e) {
			return formFail(e);
		}
	}
};
