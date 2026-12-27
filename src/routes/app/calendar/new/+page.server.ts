import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import {
	createEvent,
	listCalendars,
	parseEventForm,
	writableCalendarIds
} from '#lib/server/calendar.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail } from '#lib/server/validation.js';
import { mayKeepPrivate, parseSecret } from '#lib/server/secrets.js';
import { newEventValues } from '#lib/calendar/form.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	const [calendars, familyMembers] = await Promise.all([
		listCalendars(family.id),
		listFamilyMembers(family.id)
	]);
	const writable = calendars.filter((c) => c.writable && c.syncEnabled);
	const param = event.url.searchParams.get('date');
	const date = param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : todayFor(family);
	const calendarId = (writable.find((c) => c.isDefault) ?? writable[0]).id;
	return {
		calendars: writable,
		members: familyMembers.map(publicMember),
		me: member.id,
		allowPrivate: mayKeepPrivate(member, family),
		initial: newEventValues(date, calendarId, new Date(), family.timezone)
	};
};

export const actions: Actions = {
	default: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const [calendarIds, familyMembers] = await Promise.all([
				writableCalendarIds(family.id),
				listFamilyMembers(family.id)
			]);
			const memberIds = familyMembers.map((m) => m.id);
			const input = parseEventForm(form, family.timezone, { calendarIds, memberIds });
			const secret = parseSecret(form, { me: member, memberIds, family, allowPrivate: true });
			await createEvent(family, { ...input, ...secret });
		} catch (e) {
			return formFail(e);
		}
		redirect(303, '/app/calendar');
	}
};
