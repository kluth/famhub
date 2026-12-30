import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	getEvent,
	listCalendars,
	parseEventForm,
	skipEvent,
	updateEvent
} from '#lib/server/calendar.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { deleteEventLogged } from '#lib/server/changes.js';
import { publicMember } from '#lib/server/public.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { eventToValues } from '#lib/calendar/form.js';
import { memberViewer } from '#lib/calendar/filters.js';
import { mayKeepPrivate, parseSecret } from '#lib/server/secrets.js';
import { addPrepQuestion, finishPrep, getPrep, removePrepQuestion } from '#lib/server/prep.js';
import { homeOf, mapConfig, placesFor, resetPlace, setPlace, searching } from '#lib/server/maps.js';
import { liveKey } from '#lib/live-topics.js';
import { placeKey as placeKeyOf } from '#lib/maps.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('calendar'));
	const found = await getEvent(family.id, event.params.id, memberViewer(member.id));
	if (!found) error(404, 'Termin nicht gefunden.');
	const location = found.event.location?.trim() ?? '';
	const [calendars, familyMembers, prep, places, config] = await Promise.all([
		listCalendars(family.id),
		listFamilyMembers(family.id),
		getPrep(family.id, found.event.id),
		placesFor(family, [found.event]),
		mapConfig()
	]);
	return {
		event: {
			id: found.event.id,
			title: found.event.title,
			recurring: found.event.recurring,
			writable: found.calendar.writable,
			memberIds: found.event.memberIds,
			away: found.away,
			skipped: found.skipped
		},
		map:
			family.mapsEnabled && location && placeKeyOf(location)
				? {
						location,
						place: places[found.event.id] ?? null,
						home: homeOf(family),
						attribution: config.attribution,
						searching: searching(family.id)
					}
				: null,
		calendars,
		members: familyMembers.map(publicMember),
		me: member.id,
		allowPrivate: mayKeepPrivate(member, family),
		secret: { hiddenFrom: found.event.hiddenFrom, privateTo: found.event.privateTo },
		initial: eventToValues(found.event, family.timezone),
		prep: {
			questions: prep?.questions ?? [],
			result: prep?.result ?? null,
			doneBy: prep?.doneBy ?? null,
			started: found.event.startAt.getTime() <= Date.now()
		}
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
			const memberIds = familyMembers.map((m) => m.id);
			const input = parseEventForm(form, family.timezone, {
				calendarIds: [found.calendar.id],
				memberIds
			});
			const secret = parseSecret(form, { me: member, memberIds, family, allowPrivate: true });
			// Fremdes „Nur für …“ bleibt, wie es ist
			if (found.event.privateTo && found.event.privateTo !== member.id) {
				secret.privateTo = found.event.privateTo;
			}
			await updateEvent(family, found.event.id, { ...input, ...secret }, memberViewer(member.id));
		} catch (e) {
			return formFail(e);
		}
		redirect(303, '/app/calendar');
	},

	skip: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const memberId = raw(form, 'memberId');
		const skip = raw(form, 'skip') === '1';
		if (member.role !== 'parent' && memberId !== member.id) {
			return fail(403, { error: 'Absagen dürfen Eltern – oder die Person selbst.' });
		}
		try {
			const found = await getEvent(family.id, event.params.id, memberViewer(member.id));
			if (!found) error(404, 'Termin nicht gefunden.');
			await skipEvent({
				familyId: family.id,
				eventId: found.event.id,
				memberId,
				skip,
				actorId: member.id
			});
		} catch (e) {
			return formFail(e);
		}
		return { saved: skip ? 'Eingetragen: fällt bei diesem Termin aus.' : 'Ist wieder dabei.' };
	},

	ask: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const found = await getEvent(family.id, event.params.id, memberViewer(member.id));
			if (!found) error(404, 'Termin nicht gefunden.');
			await addPrepQuestion(family.id, found.event.id, raw(form, 'question'));
		} catch (e) {
			return formFail(e);
		}
		return { prepSaved: 'Frage notiert.' };
	},

	unask: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const found = await getEvent(family.id, event.params.id, memberViewer(member.id));
		if (!found) error(404, 'Termin nicht gefunden.');
		await removePrepQuestion(family.id, found.event.id, Number(raw(form, 'index')));
		return { prepSaved: 'Frage gestrichen.' };
	},

	done: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const found = await getEvent(family.id, event.params.id, memberViewer(member.id));
			if (!found) error(404, 'Termin nicht gefunden.');
			const followTitle = raw(form, 'followTitle').trim();
			const followDue = raw(form, 'followDue');
			if (followTitle && !followDue) throw new FormError('Bis wann ist es zu erledigen?');
			const schoolFor = raw(form, 'schoolFor') || null;
			const kids = (await listFamilyMembers(family.id)).filter((m) => m.role === 'child');
			if (schoolFor && !kids.some((k) => k.id === schoolFor)) {
				throw new FormError('Unbekanntes Kind.');
			}
			await finishPrep(family, member, found.event, {
				result: raw(form, 'result'),
				follow: followTitle ? { title: followTitle, due: followDue } : null,
				schoolFor,
				open: form
					.getAll('open')
					.filter((v): v is string => typeof v === 'string')
					.slice(0, 20)
			});
		} catch (e) {
			return formFail(e);
		}
		return { resultSaved: 'Festgehalten – die anderen Eltern bekommen Bescheid.' };
	},

	/** Ort auf der Karte von Hand festlegen (Eltern) */
	place: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const found = await getEvent(family.id, event.params.id, memberViewer(member.id));
			if (!found) error(404, 'Termin nicht gefunden.');
			await setPlace(
				family.id,
				found.event.location ?? '',
				Number(raw(form, 'lat')),
				Number(raw(form, 'lon'))
			);
		} catch (e) {
			return formFail(e);
		}
		return { saved: 'Stelle gespeichert – gilt für alle Termine an diesem Ort.' };
	},

	placeReset: async (event) => {
		const { family, member } = requireParent(event);
		const found = await getEvent(family.id, event.params.id, memberViewer(member.id));
		if (!found) error(404, 'Termin nicht gefunden.');
		await resetPlace(family, found.event.location ?? '');
		return { saved: 'FamHub sucht den Ort neu.' };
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
