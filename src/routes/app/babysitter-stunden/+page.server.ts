import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { addManualShift, markPaid, removeShift, shiftsIn } from '#lib/server/sitter-hours.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { shiftCents, shiftMinutes, totalsByName } from '#lib/sitter-hours.js';
import { addMonths } from '#lib/deadlines.js';
import { localDate, localTime } from '#lib/time.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('health'));
	const today = todayFor(family);
	const wanted = event.url.searchParams.get('monat') ?? '';
	const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(wanted) ? wanted : today.slice(0, 7);
	const now = new Date();
	// Eine laufende Schicht zählt bis jetzt, nicht bis zum geplanten Ende
	const shifts = (await shiftsIn(family, month)).map((s) => ({
		...s,
		planned: s.endAt,
		endAt: s.endAt > now && s.startAt <= now ? now : s.endAt
	}));
	return {
		today,
		month,
		prev: addMonths(`${month}-01`, -1).slice(0, 7),
		next: addMonths(`${month}-01`, 1).slice(0, 7),
		shifts: shifts.map((s) => ({
			id: s.id,
			name: s.name,
			day: localDate(s.startAt, family.timezone),
			from: localTime(s.startAt, family.timezone),
			to: localTime(s.planned, family.timezone),
			running: s.planned > now && s.startAt <= now,
			minutes: shiftMinutes(s),
			cents: shiftCents(s),
			rateCents: s.rateCents,
			paid: !!s.paidAt,
			source: s.source,
			note: s.note
		})),
		totals: totalsByName(shifts)
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addManualShift(family, form);
			return { saved: 'Eingetragen.' };
		} catch (e) {
			return formFail(e, { name: raw(form, 'name') });
		}
	},
	paid: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await markPaid(family, raw(form, 'month'), raw(form, 'name'));
			return { saved: 'Als bezahlt vermerkt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		await removeShift(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Entfernt.' };
	}
};
