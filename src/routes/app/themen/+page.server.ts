import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { forgetQuestion, recentQuestions, setTopics } from '#lib/server/topics.js';
import { formFail, raw } from '#lib/server/validation.js';
import { topicsOf } from '#lib/topics.js';

/**
 * „Themen, die … beschäftigen“ (P13): aus Wissensfragen am Tablet. Nur für Kinder, die die
 * Eltern hier einschalten. Das Kind sieht dieselbe Liste und kann Fragen löschen.
 */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	const people = await listFamilyMembers(family.id);
	const kids = people.filter(
		(p) => p.role === 'child' && (member.role === 'parent' || p.id === member.id)
	);
	const names = people.map((p) => p.displayName);
	return {
		isParent: member.role === 'parent',
		kids: await Promise.all(
			kids.map(async (k) => {
				const questions = k.topicsEnabled ? await recentQuestions(family.id, k.id) : [];
				return {
					id: k.id,
					name: k.displayName,
					enabled: k.topicsEnabled,
					topics: topicsOf(
						questions.map((q) => q.question),
						names
					),
					questions: questions.map((q) => ({ id: q.id, question: q.question }))
				};
			})
		)
	};
};

export const actions: Actions = {
	toggle: async (event) => {
		const { member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const on = raw(form, 'on') === '1';
			await setTopics(member, raw(form, 'memberId'), on);
			return { saved: on ? 'Eingeschaltet.' : 'Ausgeschaltet – gemerkte Fragen sind gelöscht.' };
		} catch (e) {
			return formFail(e);
		}
	},
	forget: async (event) => {
		const { member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await forgetQuestion(member, raw(form, 'id'));
			return { saved: 'Frage gelöscht.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
