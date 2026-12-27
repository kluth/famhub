import { deleteEventLogged } from '#lib/server/changes.js';
import type { Actions, PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import {
	createEvent,
	eventsForDays,
	getEvent,
	listCalendars,
	parseEventForm,
	updateEvent,
	writableCalendarIds
} from '#lib/server/calendar.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { requireKioskMember } from '#lib/server/kiosk.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { monthGrid, weekDays } from '#lib/calendar/view.js';
import { liveKey } from '#lib/live-topics.js';
import { KIOSK_VIEWER } from '#lib/calendar/filters.js';
import { pickupsBetween } from '#lib/server/waste.js';
import { schoolHolidaysFor } from '#lib/server/holidays.js';
import { daysOff } from '#lib/holidays.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('calendar'), liveKey('family'));
	const today = todayFor(family);
	const view = event.params.view ?? 'week';
	const date = event.params.date ?? today;
	const days = view === 'week' ? weekDays(date) : monthGrid(date).flat();
	const [events, calendars, pickups, school] = await Promise.all([
		eventsForDays(family, days[0], days.length, KIOSK_VIEWER),
		listCalendars(family.id),
		pickupsBetween(family.id, days[0], days[days.length - 1]),
		schoolHolidaysFor(family.state)
	]);
	return {
		view,
		date,
		today,
		days,
		events,
		pickups,
		off: Object.fromEntries(daysOff(days, family.state, school)),
		calendars: calendars.filter((c) => c.writable && c.syncEnabled)
	};
};

async function eventContext(familyId: string) {
	const [calendarIds, familyMembers] = await Promise.all([
		writableCalendarIds(familyId),
		listFamilyMembers(familyId)
	]);
	return { calendarIds, memberIds: familyMembers.map((m) => m.id) };
}

export const actions: Actions = {
	/** Termine eintragen darf jedes angemeldete Mitglied */
	create: async (event) => {
		const form = await event.request.formData();
		try {
			const { family } = await requireKioskMember(event);
			const input = parseEventForm(form, family.timezone, await eventContext(family.id));
			await createEvent(family, input);
			return { created: true };
		} catch (e) {
			return formFail(e);
		}
	},

	/** Ändern und Löschen nur Eltern */
	update: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			if (member.role !== 'parent') throw new FormError('Termine ändern nur Eltern.');
			const found = await getEvent(family.id, raw(form, 'id'), KIOSK_VIEWER);
			if (!found) throw new FormError('Termin nicht gefunden.');
			const ctx = await eventContext(family.id);
			const input = parseEventForm(form, family.timezone, {
				...ctx,
				calendarIds: [found.calendar.id]
			});
			await updateEvent(family, found.event.id, input, KIOSK_VIEWER);
			return { updated: true };
		} catch (e) {
			return formFail(e);
		}
	},

	delete: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			if (member.role !== 'parent') throw new FormError('Termine löschen nur Eltern.');
			const { device } = requireDevice(event);
			await deleteEventLogged(family, raw(form, 'id'), KIOSK_VIEWER, member, 'tablet', device.id);
			return { deleted: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
