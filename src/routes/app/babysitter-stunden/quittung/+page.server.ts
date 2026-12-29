import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { requireParent } from '#lib/server/auth.js';
import { shiftsIn } from '#lib/server/sitter-hours.js';
import { shiftCents, shiftMinutes, totalsByName } from '#lib/sitter-hours.js';
import { localDate, localTime } from '#lib/time.js';

/** Quittung je Babysitter und Monat – zum Ausdrucken und Unterschreiben */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireParent(event);
	const month = event.url.searchParams.get('monat') ?? '';
	const name = event.url.searchParams.get('name') ?? '';
	if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !name) error(404, 'Diese Quittung gibt es nicht.');
	const shifts = (await shiftsIn(family, month)).filter((s) => s.name === name);
	if (!shifts.length) error(404, 'Diese Quittung gibt es nicht.');
	const [total] = totalsByName(shifts);
	return {
		family: family.name,
		parent: member.displayName,
		name,
		month,
		total,
		rows: shifts.map((s) => ({
			day: localDate(s.startAt, family.timezone),
			from: localTime(s.startAt, family.timezone),
			to: localTime(s.endAt, family.timezone),
			minutes: shiftMinutes(s),
			cents: shiftCents(s)
		}))
	};
};
