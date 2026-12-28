import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import {
	balances,
	choreBoard,
	completeChore,
	createChore,
	lastDone,
	listChores,
	parseChoreForm,
	undoCompletion
} from '#lib/server/chores.js';
import { todayFor } from '#lib/server/today.js';
import { garden, replant } from '#lib/server/garden.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('chores'), liveKey('members'));
	const today = todayFor(family);
	const [familyMembers, board, allChores, points, plants, last] = await Promise.all([
		listFamilyMembers(family.id),
		choreBoard(family.id, today),
		listChores(family.id),
		balances(family.id),
		garden(family.id, today),
		lastDone(family.id)
	]);
	return {
		today,
		members: familyMembers.map(publicMember),
		board,
		chores: allChores,
		points,
		plants,
		lastDone: Object.fromEntries(last)
	};
};

export const actions: Actions = {
	create: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const ids = (await listFamilyMembers(family.id)).map((m) => m.id);
			await createChore(family.id, parseChoreForm(form, ids), todayFor(family));
			return { created: true };
		} catch (e) {
			return formFail(e);
		}
	},

	complete: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const result = await completeChore({
				familyId: family.id,
				choreId: raw(form, 'choreId'),
				actor: member,
				forMemberId: raw(form, 'forMemberId') || null,
				date: todayFor(family)
			});
			return { completed: result.points };
		} catch (e) {
			return formFail(e);
		}
	},

	replant: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await replant(family.id, raw(form, 'choreId'), raw(form, 'memberId'), todayFor(family));
			return { replanted: true };
		} catch (e) {
			return formFail(e);
		}
	},

	undo: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await undoCompletion(family.id, raw(form, 'completionId'), member, todayFor(family));
			return { undone: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
