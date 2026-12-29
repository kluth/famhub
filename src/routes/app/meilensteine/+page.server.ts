import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addMilestone,
	listMilestones,
	monthFacts,
	removeMilestone
} from '#lib/server/milestones.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { ideasForAge } from '#lib/milestones.js';
import { ageOn } from '#lib/boredom.js';
import { addMonths } from '#lib/deadlines.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('family'));
	const today = todayFor(family);
	const all = (await listFamilyMembers(family.id)).filter((m) => m.role !== 'guest');
	// Kinder sehen nur die eigene Wand; Eltern wählen
	const people = member.role === 'parent' ? all : all.filter((m) => m.id === member.id);
	const kids = people.filter((m) => m.role === 'child');
	const wanted = event.url.searchParams.get('wer');
	const who =
		people.find((m) => m.id === wanted) ?? kids[0] ?? people.find((m) => m.id === member.id);
	if (!who) return { today, people: [], who: null, wall: [], review: [], ideas: [] };
	const month = today.slice(0, 7);
	const prev = addMonths(`${month}-01`, -1).slice(0, 7);
	const [wall, now, last] = await Promise.all([
		listMilestones(family.id, who.id),
		monthFacts(family.id, who, month),
		monthFacts(family.id, who, prev)
	]);
	return {
		today,
		people: people.map((p) => ({ id: p.id, name: p.displayName, avatar: p.avatar })),
		who: { id: who.id, name: who.displayName },
		wall,
		review: [now, last],
		ideas: ideasForAge(
			ageOn(who.birthday, today),
			wall.map((w) => w.title)
		)
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await addMilestone(family.id, member, form, todayFor(family));
			return { saved: 'Auf die Wand geklebt! 🎉' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await removeMilestone(family.id, member, raw(form, 'id'));
			return { saved: 'Entfernt.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
