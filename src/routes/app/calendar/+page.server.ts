import type { PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { eventsForDays, listCalendars } from '#lib/server/calendar.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { addDays } from '#lib/chores/schedule.js';
import { memberViewer } from '#lib/calendar/filters.js';
import { pickupsBetween } from '#lib/server/waste.js';

const DAYS = 31;

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('calendar'), liveKey('members'));
	const today = todayFor(family);
	const param = event.url.searchParams.get('from');
	const from = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : today;
	const to = addDays(from, DAYS - 1);
	const [events, calendars, familyMembers, pickups] = await Promise.all([
		eventsForDays(family, from, DAYS, memberViewer(member.id)),
		listCalendars(family.id),
		listFamilyMembers(family.id),
		pickupsBetween(family.id, from, to)
	]);
	return {
		today,
		from,
		to,
		days: DAYS,
		timezone: family.timezone,
		events,
		pickups,
		calendars,
		members: familyMembers.map(publicMember)
	};
};
