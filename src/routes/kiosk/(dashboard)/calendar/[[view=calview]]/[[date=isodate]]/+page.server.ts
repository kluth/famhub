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
import { assertKioskParent, requireKioskMember } from '#lib/server/kiosk.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { monthGrid, weekDays } from '#lib/calendar/view.js';
import { liveKey } from '#lib/live-topics.js';
import { kioskViewer } from '#lib/server/secrets.js';
import { pickupsBetween } from '#lib/server/waste.js';
import { schoolHolidaysFor } from '#lib/server/holidays.js';
import { daysOff } from '#lib/holidays.js';
import { homeOf, mapConfig, placesFor, searching } from '#lib/server/maps.js';

export const load: PageServerLoad = async (event) => {
	const { device, family } = requireDevice(event);
	event.depends(liveKey('calendar'), liveKey('family'), liveKey('presence'));
	const today = todayFor(family);
	const view = event.params.view ?? 'week';
	const date = event.params.date ?? today;
	const days = view === 'week' ? weekDays(date) : monthGrid(date).flat();
	const [events, calendars, pickups, school] = await Promise.all([
		eventsForDays(family, days[0], days.length, kioskViewer(device, family)),
		listCalendars(family.id),
		pickupsBetween(family.id, days[0], days[days.length - 1]),
		schoolHolidaysFor(family.state)
	]);
	const [places, config] = await Promise.all([placesFor(family, events), mapConfig()]);
	return {
		places,
		home: homeOf(family),
		mapAttribution: config.attribution,
		placesSearching: searching(family.id),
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
			const { device, family, member } = await requireKioskMember(event);
			assertKioskParent(device, member, 'Termine ändern nur Eltern.');
			const found = await getEvent(family.id, raw(form, 'id'), kioskViewer(device, family));
			if (!found) throw new FormError('Termin nicht gefunden.');
			const ctx = await eventContext(family.id);
			const input = parseEventForm(form, family.timezone, {
				...ctx,
				calendarIds: [found.calendar.id]
			});
			await updateEvent(family, found.event.id, input, kioskViewer(device, family));
			return { updated: true };
		} catch (e) {
			return formFail(e);
		}
	},

	delete: async (event) => {
		const form = await event.request.formData();
		try {
			const { device, family, member } = await requireKioskMember(event);
			assertKioskParent(device, member, 'Termine löschen nur Eltern.');
			await deleteEventLogged(
				family,
				raw(form, 'id'),
				kioskViewer(device, family),
				member,
				'tablet',
				device.id
			);
			return { deleted: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
