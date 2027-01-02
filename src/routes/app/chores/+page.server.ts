import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import {
	balances,
	choreBoard,
	choreTitles,
	claimChore,
	completeChore,
	createChore,
	lastDone,
	listChores,
	parseChoreForm,
	releaseChore,
	reviewCompletion,
	reviewList,
	undoCompletion,
	weekPoints
} from '#lib/server/chores.js';
import { addDays } from '#lib/chores/schedule.js';
import { childProgress, trends } from '#lib/server/progress.js';
import {
	createProposal,
	decideProposal,
	listProposals,
	parseProposal
} from '#lib/server/proposals.js';
import { todayFor } from '#lib/server/today.js';
import { loadTemplates } from '#lib/server/chore-templates.js';
import { garden, replant } from '#lib/server/garden.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('chores'), liveKey('members'));
	const today = todayFor(family);
	const isParent = member.role === 'parent';
	const [progress, trendList, proposalList, templates] = await Promise.all([
		childProgress(family),
		isParent ? trends(family) : Promise.resolve([]),
		listProposals(family.id),
		isParent ? loadTemplates(family.id) : Promise.resolve({ templates: [], lists: [] })
	]);
	const [familyMembers, board, allChores, points, plants, last, review, week] = await Promise.all([
		listFamilyMembers(family.id),
		choreBoard(family.id, today),
		listChores(family.id),
		balances(family.id),
		garden(family.id, today),
		lastDone(family.id),
		isParent ? reviewList(family.id, addDays(today, -3)) : Promise.resolve([]),
		weekPoints(family)
	]);
	return {
		today,
		members: familyMembers.map(publicMember),
		board,
		chores: allChores,
		points,
		plants,
		lastDone: Object.fromEntries(last),
		review,
		week,
		progress,
		trends: trendList,
		// Kinder sehen nur die eigenen Vorschläge
		proposals: isParent ? proposalList : proposalList.filter((p) => p.memberId === member.id),
		goals: Object.fromEntries(familyMembers.map((m) => [m.id, m.weekGoal])),
		templates: templates.templates,
		lists: templates.lists
	};
};

export const actions: Actions = {
	create: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const ids = (await listFamilyMembers(family.id)).map((m) => m.id);
			// Aus einer Vorlage: je Auswahl eine Aufgabe („Bad aufräumen“, „Flur aufräumen“)
			const titles = choreTitles(form);
			const input = parseChoreForm(form, ids);
			for (const title of titles.length ? titles : [input.title]) {
				await createChore(family.id, { ...input, title }, todayFor(family));
			}
			return { created: Math.max(1, titles.length) };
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
				date: todayFor(family),
				photo: form.get('photo'),
				photoBefore: form.get('photoBefore')
			});
			return { completed: result.points, pending: result.pending };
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

	propose: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await createProposal(family, member, parseProposal(form));
			return { proposed: true };
		} catch (e) {
			return formFail(e);
		}
	},

	decide: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const body = await decideProposal(family, member, raw(form, 'id'), {
				verdict: raw(form, 'verdict'),
				points: raw(form, 'points'),
				note: raw(form, 'note')
			});
			return { decided: body };
		} catch (e) {
			return formFail(e);
		}
	},

	review: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const { body } = await reviewCompletion(family.id, raw(form, 'id'), member, {
				verdict: raw(form, 'verdict'),
				points: raw(form, 'points'),
				note: raw(form, 'note')
			});
			return { reviewed: body };
		} catch (e) {
			return formFail(e);
		}
	},

	claim: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const r = await claimChore({
				familyId: family.id,
				choreId: raw(form, 'choreId'),
				actor: member,
				forMemberId: raw(form, 'forMemberId') || null,
				date: todayFor(family)
			});
			return { claimed: `${r.icon} ${r.title}` };
		} catch (e) {
			return formFail(e);
		}
	},

	release: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await releaseChore({
				familyId: family.id,
				choreId: raw(form, 'choreId'),
				actor: member,
				forMemberId: raw(form, 'forMemberId') || null,
				date: todayFor(family)
			});
			return { released: true };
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
