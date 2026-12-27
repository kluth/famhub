import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { getEvent, listCalendars, parseEventForm, updateEvent } from '#lib/server/calendar.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { deleteEventLogged } from '#lib/server/changes.js';
import { publicMember } from '#lib/server/public.js';
import { formFail } from '#lib/server/validation.js';
import { eventToValues } from '#lib/calendar/form.js';
import { memberViewer } from '#lib/calendar/filters.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	const found = await getEvent(family.id, event.params.id, memberViewer(member.id));
	if (!found) error(404, 'Termin nicht gefunden.');
	const [calendars, familyMembers] = await Promise.all([
		listCalendars(family.id),
		listFamilyMembers(family.id)
	]);
	return {
		event: {
			id: found.event.id,
			title: found.event.title,
			recurring: found.event.recurring,
			writable: found.calendar.writable
		},
		calendars,
		members: familyMembers.map(publicMember),
		initial: eventToValues(found.event, family.timezone)
	};
};

export const actions: Actions = {
	update: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const found = await getEvent(family.id, event.params.id, memberViewer(member.id));
			if (!found) error(404, 'Termin nicht gefunden.');
			const familyMembers = await listFamilyMembers(family.id);
			const input = parseEventForm(form, family.timezone, {
				calendarIds: [found.calendar.id],
				memberIds: familyMembers.map((m) => m.id)
			});
			await updateEvent(family, found.event.id, input, memberViewer(member.id));
		} catch (e) {
			return formFail(e);
		}
		redirect(303, '/app/calendar');
	},

	delete: async (event) => {
		const { family, member } = requireFamilyMember(event);
		try {
			await deleteEventLogged(family, event.params.id, memberViewer(member.id), member, 'app');
		} catch (e) {
			return formFail(e);
		}
		redirect(303, '/app/calendar');
	}
};
