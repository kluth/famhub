import { formatDayPattern } from '#lib/pharmacy.js';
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
	prnOverview,
	removeMedication,
	saveAllergies,
	savePollenRegion,
	stopMedication,
	undoDose,
	updateMedication
} from '#lib/server/health.js';
import { addDays } from '#lib/chores/schedule.js';
import { addSymptomFromForm, doctorText, removeSymptom, symptomLog } from '#lib/server/symptoms.js';
import { liveKey } from '#lib/live-topics.js';
import { localTime } from '#lib/time.js';
import { activeOn, doseSlots, pollenDays, regionsFor } from '#lib/health.js';
import { hayfeverLevel } from '#lib/health-year.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('health'), liveKey('members'), liveKey('family'));
	const today = todayFor(family);
	const [people, meds, doses, forecast, weather, log] = await Promise.all([
		listFamilyMembers(family.id),
		listMedications(family.id),
		dosesBetween(family.id, addDays(today, -6), today),
		pollenForecast(family.pollenRegion),
		getWeather(family.latitude, family.longitude, family.timezone),
		// Kinder sehen nur ihren eigenen Verlauf
		symptomLog(family, member.role === 'child' ? member.id : null)
	]);
	const active = meds.filter((m) => activeOn(m, today));
	const prn = await prnOverview(family, active);
	// Verlauf je Person, nur wer etwas notiert hat (oder ein Fieberthermometer-Eintrag)
	const noted = [...new Set(log.filter((e) => e.kind !== 'dose').map((e) => e.memberId))];
	const symptoms = noted.map((id) => {
		const entries = log.filter((e) => e.memberId === id);
		const name = people.find((p) => p.id === id)?.displayName ?? '';
		return {
			memberId: id,
			entries: entries.slice(0, 30).map((e) => ({
				id: e.id,
				kind: e.kind,
				temperature: e.temperature,
				text: e.text,
				day: new Intl.DateTimeFormat('de-DE', {
					timeZone: family.timezone,
					weekday: 'short',
					day: '2-digit',
					month: '2-digit'
				}).format(e.at),
				time: localTime(e.at, family.timezone)
			})),
			doctor: doctorText(entries, name, family.timezone)
		};
	});
	const doseToday = doses.filter((d) => d.day === today);
	// Heuschnupfen-Tagebuch (P20): die letzten Einträge je Person mit Allergie
	const hayfever = Object.fromEntries(
		people
			.filter((p) => p.pollenAllergies.length && (member.role !== 'child' || p.id === member.id))
			.map((p) => [
				p.id,
				log
					.filter((e) => e.memberId === p.id && hayfeverLevel(e.text) !== null)
					.slice(0, 7)
					.map((e) => ({
						level: hayfeverLevel(e.text)!,
						day: new Intl.DateTimeFormat('de-DE', {
							timeZone: family.timezone,
							day: '2-digit',
							month: '2-digit'
						}).format(e.at)
					}))
			])
	);
	return {
		hayfever,
		today,
		people: people.map((p) => ({ ...publicMember(p), pollenAllergies: p.pollenAllergies })),
		medications: meds.map((m) => ({
			...m,
			active: activeOn(m, today),
			future: m.startOn > today,
			/** Behandlungsplan läuft (auch an Tagen ohne Behandlung) */
			inRange: m.startOn <= today && (!m.endOn || m.endOn >= today),
			pattern: formatDayPattern(m.days),
			lastGiven: doses.filter((d) => d.medicationId === m.id).at(-1) ?? null
		})),
		slots: doseSlots(active, doseToday, today, localTime(new Date(), family.timezone)),
		doseToday,
		/** Bei Bedarf: heute schon gegeben */
		asNeeded: active
			.filter((m) => m.asNeeded)
			.map((m) => ({
				...m,
				given: doseToday.filter((d) => d.medicationId === m.id),
				status: prn.find((p) => p.medicationId === m.id) ?? null
			})),
		symptoms,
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
		const medicationId = raw(form, 'medicationId');
		const result = await giveDose(family, {
			medicationId,
			time: raw(form, 'time') || null,
			givenBy: member.id,
			// Trotz Warnung: nur Eltern
			force: member.role === 'parent' && form.get('force') === 'on'
		});
		if (typeof result === 'object') {
			return fail(409, {
				warning: result.warning,
				medicationId,
				mayForce: member.role === 'parent'
			});
		}
		if (result === 'already') return { saved: 'War schon abgehakt.' };
		if (result !== 'ok') return fail(400, { error: 'Das Medikament ist heute nicht dran.' });
		return { saved: 'Abgehakt.' };
	},
	/** Fieber oder Beschwerden notieren (alle; Kinder nur für sich) */
	symptom: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		if (member.role === 'child') form.set('memberId', member.id);
		try {
			await addSymptomFromForm(family, form, member.id);
			return { saved: 'Notiert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	removeSymptom: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeSymptom(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.' };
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
