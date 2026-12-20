import { error, type RequestEvent } from '@sveltejs/kit';
import { FormError, formFail, raw } from './validation.js';
import * as shopping from './shopping.js';
import { CATEGORY_KEYS, normalizeOrder } from '#lib/shopping/categories.js';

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
				const ok = await shopping.updateItem(a.familyId, raw(form, 'id'), {
					name: raw(form, 'name'),
					quantity: raw(form, 'quantity'),
					category: raw(form, 'category')
				});
				if (!ok) throw new FormError('Artikel nicht gefunden.');
				return { updated: true };
			}),

		remove: (event: RequestEvent) =>
			run(event, async (a, form) => {
				await shopping.deleteItem(a.familyId, raw(form, 'id'));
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
export async function loadShopping(familyId: string, selected: string | null) {
	const lists = await shopping.listLists(familyId);
	const current =
		(selected && (await shopping.getList(familyId, selected))) ||
		(await shopping.getList(familyId, lists[0].id));
	if (!current) error(404, 'Liste nicht gefunden.');
	const [items, suggestions] = await Promise.all([
		shopping.listItems(familyId, current.id),
		shopping.suggestions(familyId, current.id)
	]);
	return {
		lists,
		list: {
			id: current.id,
			name: current.name,
			icon: current.icon,
			categoryOrder: current.categoryOrder
		},
		items,
		suggestions
	};
}
