import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { candidatesFor, choosePhoto, chosenFor, toggleVote } from '#lib/server/photo-calendar.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { calendarYear, monthPhoto } from '#lib/photo-calendar.js';
import { error } from '@sveltejs/kit';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('family'));
	const today = todayFor(family);
	const year = Number(event.url.searchParams.get('jahr') ?? calendarYear(today));
	const month = Number(event.url.searchParams.get('monat') ?? 1);
	if (!Number.isInteger(year) || year < 2000 || year > 2100)
		error(404, 'Dieses Jahr gibt es nicht.');
	if (!Number.isInteger(month) || month < 1 || month > 12)
		error(404, 'Diesen Monat gibt es nicht.');
	const [candidates, chosen] = await Promise.all([
		candidatesFor(family, month, member.id),
		chosenFor(family.id, year)
	]);
	return {
		year,
		month,
		candidates,
		chosen: chosen[month] ?? null,
		pick: monthPhoto(candidates, chosen[month] ?? null),
		done: Object.keys(chosen).map(Number),
		parent: member.role === 'parent'
	};
};

export const actions: Actions = {
	vote: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const on = await toggleVote(family.id, member.id, raw(form, 'id'));
			return { saved: on ? '👍 Daumen hoch!' : 'Daumen zurückgenommen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	choose: async (event) => {
		const { family, member } = requireFamilyMember(event);
		if (member.role !== 'parent') error(403, 'Nur für Eltern.');
		const form = await event.request.formData();
		try {
			await choosePhoto(
				family.id,
				Number(raw(form, 'year')),
				Number(raw(form, 'month')),
				raw(form, 'id')
			);
			return { saved: 'Kommt in den Kalender.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
