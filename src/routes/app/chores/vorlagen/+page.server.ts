import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import {
	addItems,
	addList,
	addTemplate,
	deleteList,
	deleteTemplate,
	loadTemplates,
	removeItem
} from '#lib/server/chore-templates.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('chores'));
	return await loadTemplates(family.id);
};

export const actions: Actions = {
	addTemplate: async (event) => {
		const { family } = requireParent(event);
		try {
			const title = await addTemplate(family.id, await event.request.formData());
			return { at: 'template', saved: `Vorlage „${title}“ gespeichert.` };
		} catch (e) {
			return formFail(e, { at: 'template' });
		}
	},
	removeTemplate: async (event) => {
		const { family } = requireParent(event);
		await deleteTemplate(family.id, raw(await event.request.formData(), 'id'));
		return { at: 'template', saved: 'Vorlage gelöscht.' };
	},
	addList: async (event) => {
		const { family } = requireParent(event);
		try {
			const name = await addList(family.id, await event.request.formData());
			return { at: 'list', saved: `Liste „${name}“ angelegt – jetzt als {${name}} nutzbar.` };
		} catch (e) {
			return formFail(e, { at: 'list' });
		}
	},
	removeList: async (event) => {
		const { family } = requireParent(event);
		await deleteList(family.id, raw(await event.request.formData(), 'id'));
		return { at: 'list', saved: 'Liste gelöscht.' };
	},
	addItem: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const id = raw(form, 'id');
		try {
			const r = await addItems(family.id, id, raw(form, 'item'));
			return { at: id, saved: `${r.added.join(', ')} steht jetzt in „${r.list}“.` };
		} catch (e) {
			return formFail(e, { at: id });
		}
	},
	removeItem: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const id = raw(form, 'id');
		await removeItem(family.id, id, raw(form, 'item'));
		return { at: id, saved: `„${raw(form, 'item')}“ entfernt.` };
	}
};
