import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import {
	addOwnItem,
	createSharedList,
	listSharedLists,
	removeOwnItem,
	removeSharedList,
	takeOwn
} from '#lib/server/shared-lists.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('family'));
	const today = todayFor(family);
	return {
		today,
		family: family.name,
		origin: event.url.origin,
		lists: await listSharedLists(family.id, today)
	};
};

export const actions: Actions = {
	create: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await createSharedList(family.id, form, todayFor(family));
			return { saved: 'Liste angelegt – jetzt den Link teilen.' };
		} catch (e) {
			return formFail(e, { title: raw(form, 'title') });
		}
	},
	item: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addOwnItem(family.id, raw(form, 'listId'), raw(form, 'text'));
			return { saved: 'Zeile ergänzt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	take: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await takeOwn(family.id, raw(form, 'id'), raw(form, 'free') === '1' ? null : family.name);
			return { saved: raw(form, 'free') === '1' ? 'Wieder frei.' : 'Übernehmt ihr.' };
		} catch (e) {
			return formFail(e);
		}
	},
	removeItem: async (event) => {
		const { family } = requireParent(event);
		await removeOwnItem(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Zeile entfernt.' };
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		await removeSharedList(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Liste und Link gelöscht.' };
	}
};
