import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addOption,
	checksOf,
	listOptions,
	removeOption,
	saveChildNote,
	toggleCheck
} from '#lib/server/schoolchange.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { sortOptions } from '#lib/schoolchange.js';

/** Schulwechsel (P13): Schulen zur Auswahl, Notizen auch vom Kind, Checkliste */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('learn'));
	const today = todayFor(family);
	const people = await listFamilyMembers(family.id);
	const kids = people
		.filter((p) => p.role === 'child' && (member.role === 'parent' || p.id === member.id))
		.map((k) => ({ id: k.id, name: k.displayName }));
	const all = await listOptions(family.id);
	const checks = await checksOf(family.id);
	return {
		today,
		isParent: member.role === 'parent',
		kids: kids.map((k) => ({
			...k,
			done: checks[k.id] ?? [],
			options: sortOptions(
				all.filter((o) => o.memberId === k.id),
				today
			).map((o) => ({
				id: o.id,
				name: o.name,
				way: o.way,
				wayMinutes: o.wayMinutes,
				openDay: o.openDay,
				openTime: o.openTime,
				registerBy: o.registerBy,
				parentNote: o.parentNote,
				childNote: o.childNote,
				childVote: o.childVote,
				inCalendar: !!o.eventId,
				inDeadlines: !!o.deadlineId
			}))
		}))
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const row = await addOption(family, member, form);
			return { saved: `„${row.name}“ eingetragen.` };
		} catch (e) {
			return formFail(e, { name: raw(form, 'name') });
		}
	},
	note: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await saveChildNote(family, member, form);
			return { saved: 'Gemerkt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await removeOption(family, member, raw(form, 'id'));
			return { saved: 'Gelöscht.' };
		} catch (e) {
			return formFail(e);
		}
	},
	check: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await toggleCheck(family, member, raw(form, 'memberId'), raw(form, 'key'));
			return {};
		} catch (e) {
			return formFail(e);
		}
	}
};
