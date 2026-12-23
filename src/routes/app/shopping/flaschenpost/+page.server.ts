import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import * as shopping from '#lib/server/shopping.js';
import {
	FP_MAX_ITEMS,
	flaschenpostMatches,
	flaschenpostTerms,
	rememberFlaschenpost,
	setFamilyZip
} from '#lib/server/flaschenpost.js';
import { liveKey } from '#lib/live-topics.js';

function requireParent(event: Parameters<typeof requireFamilyMember>[0]) {
	const ctx = requireFamilyMember(event);
	if (ctx.member.role !== 'parent') error(403, 'Den Flaschenpost-Zettel machen nur Eltern.');
	return ctx;
}

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('shopping'));
	if (member.role !== 'parent') return { allowed: false as const };
	const zip = family.flaschenpostZip ?? family.offersZip ?? null;
	const lists = await shopping.listLists(family.id);
	const wanted = event.url.searchParams.get('list');
	const list = lists.find((l) => l.id === wanted) ?? lists[0];
	let terms = null;
	let termsError: string | null = null;
	if (zip) {
		try {
			terms = await flaschenpostTerms(zip);
			if (!terms) termsError = `Flaschenpost liefert nicht an ${zip}.`;
		} catch (e) {
			termsError = e instanceof FormError ? e.message : 'Flaschenpost ist gerade nicht erreichbar.';
		}
	}
	const items = terms
		? (await shopping.listItems(family.id, list.id))
				.filter((i) => !i.checked)
				.slice(0, FP_MAX_ITEMS)
		: [];
	return {
		allowed: true as const,
		zip,
		terms,
		termsError,
		lists: lists.map((l) => ({ id: l.id, name: l.name, icon: l.icon, openCount: l.openCount })),
		list: { id: list.id, name: list.name },
		items: items.map((i) => ({ id: i.id, name: i.name, quantity: i.quantity })),
		// Wird nachgereicht: Die Seite steht sofort, der Katalog braucht beim ersten Mal etwas
		matches: terms
			? flaschenpostMatches(family.id, terms, items)
					.then((rows) => ({ rows, error: null }))
					.catch((e: unknown) => ({
						rows: [],
						error: e instanceof FormError ? e.message : 'Flaschenpost ist gerade nicht erreichbar.'
					}))
			: null
	};
};

export const actions: Actions = {
	zip: async (event) => {
		const form = await event.request.formData();
		try {
			const { family } = requireParent(event);
			const terms = await setFamilyZip(family.id, raw(form, 'zip'));
			return { zipSaved: terms.city ?? terms.zip };
		} catch (e) {
			return formFail(e);
		}
	},

	/** Gewählte Gebinde merken und auf Wunsch abhaken – bestellt wird im Shop */
	save: async (event) => {
		const form = await event.request.formData();
		try {
			const { family } = requireParent(event);
			const zip = family.flaschenpostZip ?? family.offersZip;
			const terms = zip ? await flaschenpostTerms(zip) : null;
			if (!terms) throw new FormError('Bitte zuerst eine Postleitzahl eintragen.');
			const listId = raw(form, 'listId');
			const open = (await shopping.listItems(family.id, listId))
				.filter((i) => !i.checked)
				.slice(0, FP_MAX_ITEMS);
			const chosen = open
				.map((item) => ({ item, sku: raw(form, `pick:${item.id}`) }))
				.filter((c) => c.sku);
			if (!chosen.length) throw new FormError('Bitte mindestens einen Artikel auswählen.');
			// Produktdaten nicht vom Formular übernehmen, sondern aus der eigenen Suche
			const matches = await flaschenpostMatches(
				family.id,
				terms,
				chosen.map((c) => c.item)
			);
			const picks = chosen
				.map(({ item, sku }) => ({
					item,
					product: matches.find((m) => m.itemId === item.id)?.options.find((o) => o.sku === sku)
				}))
				.filter(
					(p): p is { item: (typeof open)[number]; product: NonNullable<typeof p.product> } =>
						!!p.product
				);
			await rememberFlaschenpost(
				family.id,
				picks.map((p) => ({ name: p.item.name, product: p.product }))
			);
			if (raw(form, 'checkOff') === 'on') {
				for (const p of picks) await shopping.setChecked(family.id, p.item.id, true);
			}
			return { saved: picks.length, checkedOff: raw(form, 'checkOff') === 'on' };
		} catch (e) {
			return formFail(e);
		}
	}
};
