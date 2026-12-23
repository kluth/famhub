import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { getWeather } from '#lib/server/weather.js';
import {
	addMedication,
	dosesBetween,
	giveDose,
	listMedications,
	parseMedicationForm,
	pollenForecast,
	removeMedication,
	saveAllergies,
	savePollenRegion,
	stopMedication,
	undoDose,
	updateMedication
} from '#lib/server/health.js';
import { addDays } from '#lib/chores/schedule.js';
import { liveKey } from '#lib/live-topics.js';
import { localTime } from '#lib/time.js';
import { activeOn, doseSlots, pollenDays, regionsFor } from '#lib/health.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('health'), liveKey('members'), liveKey('family'));
	const today = todayFor(family);
	const [people, meds, doses, forecast, weather] = await Promise.all([
		listFamilyMembers(family.id),
		listMedications(family.id),
		dosesBetween(family.id, addDays(today, -6), today),
		pollenForecast(family.pollenRegion),
		getWeather(family.latitude, family.longitude, family.timezone)
	]);
	const active = meds.filter((m) => activeOn(m, today));
	const doseToday = doses.filter((d) => d.day === today);
	return {
		today,
		people: people.map((p) => ({ ...publicMember(p), pollenAllergies: p.pollenAllergies })),
		medications: meds.map((m) => ({
			...m,
			active: activeOn(m, today),
			future: m.startOn > today,
			lastGiven: doses.filter((d) => d.medicationId === m.id).at(-1) ?? null
		})),
		slots: doseSlots(active, doseToday, today, localTime(new Date(), family.timezone)),
		doseToday,
		/** Bei Bedarf: heute schon gegeben */
		asNeeded: active
			.filter((m) => m.asNeeded)
			.map((m) => ({ ...m, given: doseToday.filter((d) => d.medicationId === m.id) })),
		pollen: {
			region: family.pollenRegion,
			regions: regionsFor(family.state),
			updated: forecast?.updated ?? null,
			days: forecast ? pollenDays(forecast, today) : null
		},
		uv: weather?.days[0]?.uvIndex ?? null
	};
};

export const actions: Actions = {
	/** Dosis abhaken (auch aus der Mitteilung heraus) */
	give: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const result = await giveDose(family, {
			medicationId: raw(form, 'medicationId'),
			time: raw(form, 'time') || null,
			givenBy: member.id
		});
		if (result === 'already') return { saved: 'War schon abgehakt.' };
		if (result !== 'ok') return fail(400, { error: 'Das Medikament ist heute nicht dran.' });
		return { saved: 'Abgehakt.' };
	},
	undo: async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		await undoDose(family, raw(form, 'id'));
		return { saved: 'Wieder offen.' };
	},
	add: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addMedication(family.id, await parseMedicationForm(family.id, form, todayFor(family)));
			return { saved: 'Medikament eingetragen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	update: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const input = await parseMedicationForm(family.id, form, todayFor(family));
			await updateMedication(family.id, raw(form, 'id'), input);
			return { saved: 'Gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	stop: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await stopMedication(family.id, raw(form, 'id'), todayFor(family));
		return { saved: 'Beendet.' };
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeMedication(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
	},
	region: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await savePollenRegion(family.id, form);
			return { saved: 'Gebiet gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	allergies: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await saveAllergies(family.id, raw(form, 'memberId'), form.getAll('pollen').map(String));
		return { saved: 'Pollen gespeichert.' };
	}
};
