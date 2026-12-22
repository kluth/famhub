import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import {
	createTurn,
	deleteTurn,
	listTurns,
	moveTurn,
	parseTurnForm,
	updateTurn
} from '#lib/server/turns.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('turns'), liveKey('members'));
	const [people, turns] = await Promise.all([
		listFamilyMembers(family.id),
		listTurns(family.id, todayFor(family))
	]);
	return { people: people.map(publicMember), turns };
};

export const actions: Actions = {
	create: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await createTurn(family.id, await parseTurnForm(family.id, form), todayFor(family));
			return { saved: 'Angelegt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	update: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await updateTurn(
				family.id,
				raw(form, 'id'),
				await parseTurnForm(family.id, form),
				todayFor(family)
			);
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deleteTurn(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
	},
	/** Weiter (ohne `to`) oder jemand Bestimmtes einsetzen */
	move: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await moveTurn({
				familyId: family.id,
				id: raw(form, 'id'),
				actor: member,
				today: todayFor(family),
				to: raw(form, 'to') || null
			});
			return { moved: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
