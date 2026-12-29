import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { addIdea, familyIdeas, removeIdea, setDefaults } from '#lib/server/boredom.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { DEFAULT_IDEAS } from '#lib/boredom.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('together'));
	return {
		ideas: await familyIdeas(family.id),
		defaults: DEFAULT_IDEAS,
		useDefaults: family.boredomDefaults
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addIdea(family.id, form);
			return { saved: 'Ab ins Glas!' };
		} catch (e) {
			return formFail(e, { text: raw(form, 'text') });
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		await removeIdea(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Idee herausgenommen.' };
	},
	defaults: async (event) => {
		const { family } = requireParent(event);
		const on = raw(await event.request.formData(), 'on') === '1';
		await setDefaults(family.id, on);
		return { saved: on ? 'Mitgelieferte Ideen sind dabei.' : 'Nur noch eure eigenen Ideen.' };
	}
};
