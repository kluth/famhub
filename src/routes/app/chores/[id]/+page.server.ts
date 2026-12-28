import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { archiveChore, listChores, parseChoreForm, updateChore } from '#lib/server/chores.js';
import { todayFor } from '#lib/server/today.js';
import { formFail } from '#lib/server/validation.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	const [chore] = (await listChores(family.id)).filter((c) => c.id === event.params.id);
	if (!chore) error(404, 'Aufgabe nicht gefunden.');
	const familyMembers = await listFamilyMembers(family.id);
	return { chore, members: familyMembers.map(publicMember), today: todayFor(family) };
};

export const actions: Actions = {
	update: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const ids = (await listFamilyMembers(family.id)).map((m) => m.id);
			await updateChore(family.id, event.params.id, parseChoreForm(form, ids), todayFor(family));
		} catch (e) {
			return formFail(e);
		}
		redirect(303, '/app/chores');
	},

	archive: async (event) => {
		const { family } = requireParent(event);
		try {
			await archiveChore(family.id, event.params.id);
		} catch (e) {
			return formFail(e);
		}
		redirect(303, '/app/chores');
	}
};
