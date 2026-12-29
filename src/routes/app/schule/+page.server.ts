import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import {
	SCHOOL_FIELDS,
	appendSchoolNote,
	listSchoolFiles,
	saveSchoolFile
} from '#lib/server/prep.js';
import { schoolYear } from '#lib/prep.js';
import { liveKey } from '#lib/live-topics.js';

function yearFrom(param: string | null, today: string) {
	return param && /^\d{4}\/\d{2}$/.test(param) ? param : schoolYear(today);
}

function shift(year: string, by: number) {
	const start = Number(year.slice(0, 4)) + by;
	return `${start}/${String((start + 1) % 100).padStart(2, '0')}`;
}

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('orga'));
	const today = todayFor(family);
	const current = schoolYear(today);
	const year = yearFrom(event.url.searchParams.get('jahr'), today);
	return {
		year,
		current,
		previous: shift(year, -1),
		next: year < current ? shift(year, 1) : null,
		kids: await listSchoolFiles(family.id, year)
	};
};

export const actions: Actions = {
	save: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const memberId = raw(form, 'memberId');
		try {
			const year = yearFrom(raw(form, 'year'), todayFor(family));
			await saveSchoolFile(
				family.id,
				memberId,
				year,
				Object.fromEntries(SCHOOL_FIELDS.map((k) => [k, raw(form, k)]))
			);
		} catch (e) {
			return formFail(e);
		}
		return { saved: 'Schulakte gespeichert.', at: memberId };
	},

	note: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const memberId = raw(form, 'memberId');
		try {
			await appendSchoolNote(family, memberId, raw(form, 'text'));
		} catch (e) {
			return formFail(e);
		}
		return { saved: 'Notiz steht oben in der Akte.', at: memberId };
	}
};
