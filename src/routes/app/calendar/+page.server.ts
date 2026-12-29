import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { eventsForDays, listCalendars } from '#lib/server/calendar.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { addDays } from '#lib/chores/schedule.js';
import { memberViewer } from '#lib/calendar/filters.js';
import { pickupsBetween } from '#lib/server/waste.js';
import { schoolHolidaysFor } from '#lib/server/holidays.js';
import { daysOff } from '#lib/holidays.js';
import { decideRequest, openRequestsFor } from '#lib/server/event-requests.js';
import { formFail, raw } from '#lib/server/validation.js';

const DAYS = 31;

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('calendar'), liveKey('members'));
	const today = todayFor(family);
	const param = event.url.searchParams.get('from');
	const from = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : today;
	const to = addDays(from, DAYS - 1);
	const [events, calendars, familyMembers, pickups, school, requests] = await Promise.all([
		eventsForDays(family, from, DAYS, memberViewer(member.id)),
		listCalendars(family.id),
		listFamilyMembers(family.id),
		pickupsBetween(family.id, from, to),
		schoolHolidaysFor(family.state),
		openRequestsFor(family.id, member)
	]);
	const off = daysOff(
		Array.from({ length: DAYS }, (_, i) => addDays(from, i)),
		family.state,
		school
	);
	return {
		now: new Date(),
		today,
		from,
		to,
		days: DAYS,
		timezone: family.timezone,
		events,
		pickups,
		off: Object.fromEntries(off),
		calendars,
		requests,
		members: familyMembers.map(publicMember)
	};
};

export const actions: Actions = {
	/** Termin-Wunsch per Sprache: eintragen oder nicht (P2) */
	request: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const done = await decideRequest(family, member, raw(form, 'id'), raw(form, 'ok') === '1');
			return { decided: done.status === 'yes' ? 'Eingetragen.' : 'Abgelehnt.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
