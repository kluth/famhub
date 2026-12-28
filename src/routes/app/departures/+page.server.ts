import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	addStop,
	boards,
	listStops,
	parseStopForm,
	removeStop,
	searchStops,
	updateStop
} from '#lib/server/departures.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('travel'), liveKey('members'));
	const [stops, people] = await Promise.all([listStops(family.id), listFamilyMembers(family.id)]);
	return {
		people: people.map(publicMember),
		stops: stops.map((s) => ({
			id: s.id,
			name: s.name,
			label: s.label,
			walkMinutes: s.walkMinutes,
			lines: s.lines,
			direction: s.direction,
			memberIds: s.memberIds,
			showFrom: s.showFrom,
			showUntil: s.showUntil,
			watchTime: s.watchTime,
			rideMinutes: s.rideMinutes
		})),
		boards: await boards(stops, 3000),
		now: new Date().toISOString()
	};
};

export const actions: Actions = {
	search: async (event) => {
		requireParent(event);
		const form = await event.request.formData();
		const query = raw(form, 'query');
		try {
			const stops = await searchStops(query);
			if (!stops.length) throw new FormError('Keine Haltestelle gefunden. Bitte mit Ort suchen.');
			return { found: stops, query };
		} catch (e) {
			return formFail(e);
		}
	},
	add: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const [stopId = '', ...rest] = raw(form, 'pick').split('|');
			await addStop(family.id, { stopId, name: rest.join('|') }, parseStopForm(form));
			return { saved: 'Haltestelle hinzugefügt.' };
		} catch (e) {
			return formFail(e);
		}
	},
	update: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await updateStop(family.id, raw(form, 'id'), parseStopForm(form));
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeStop(family.id, raw(form, 'id'));
		return { saved: 'Haltestelle entfernt.' };
	}
};
