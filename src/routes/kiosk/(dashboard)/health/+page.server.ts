import { FACE_ONLY_TEXT, parentMayAct } from '#lib/roles.js';
import { fail, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { OTHER_MEMBER, kioskActor } from '#lib/server/kiosk.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, raw } from '#lib/server/validation.js';
import { getWeather } from '#lib/server/weather.js';
import { kioskDoses, giveDose, pollenForecast, prnOverview, undoDose } from '#lib/server/health.js';
import { liveKey } from '#lib/live-topics.js';
import { babysitterActive, pollenDays } from '#lib/health.js';

export const load: PageServerLoad = async (event) => {
	const { family, device } = requireDevice(event);
	event.depends(liveKey('health'), liveKey('members'));
	const today = todayFor(family);
	const [meds, people, forecast, weather] = await Promise.all([
		kioskDoses(family, device),
		listFamilyMembers(family.id),
		pollenForecast(family.pollenRegion),
		getWeather(family.latitude, family.longitude, family.timezone)
	]);
	const prn = await prnOverview(family, meds.medications);
	return {
		slots: meds.slots,
		doses: meds.doses,
		asNeeded: meds.medications
			.filter((m) => m.asNeeded)
			.map((m) => ({
				id: m.id,
				memberId: m.memberId,
				name: m.name,
				dose: m.dose,
				note: m.note,
				given: meds.doses.filter((d) => d.medicationId === m.id).map((d) => d.time),
				next: prn.find((p) => p.medicationId === m.id)?.next ?? null
			})),
		notes: Object.fromEntries(meds.medications.map((m) => [m.id, m.note])),
		pollen: {
			people: people
				.filter((p) => p.pollenAllergies.length)
				.map((p) => ({ id: p.id, allergies: p.pollenAllergies })),
			days: forecast ? pollenDays(forecast, today) : null,
			configured: family.pollenRegion !== null
		},
		uv: weather?.days[0]?.uvIndex ?? null
	};
};

/**
 * Medizin abhaken oder zurücknehmen: nur ein angemeldeter Elternteil – oder ohne Anmeldung im
 * Babysitter-Modus. Kinder sollen keine Dosis abhaken, an die dann alle glauben.
 */
async function caregiver(event: RequestEvent) {
	const { device, family, member, mismatch } = await kioskActor(event);
	if (mismatch) throw new FormError(OTHER_MEMBER);
	if (member?.role === 'parent') {
		if (!parentMayAct(member, device.activeMemberVia)) throw new FormError(FACE_ONLY_TEXT);
		return { family, member };
	}
	// Oma oder Babysitterin als Gast: darf Medizin abhaken (steht im Verlauf mit Namen)
	if (member?.role === 'guest') return { family, member };
	if (!member && babysitterActive(family.babysitterUntil)) return { family, member: null };
	throw new FormError('Medizin haken nur Eltern oder Gäste ab – bitte unten aufs Bild tippen.');
}

export const actions: Actions = {
	give: async (event) => {
		try {
			const { family, member } = await caregiver(event);
			const form = await event.request.formData();
			const result = await giveDose(family, {
				medicationId: raw(form, 'medicationId'),
				time: raw(form, 'time') || null,
				givenBy: member?.id ?? null
			});
			if (typeof result === 'object') {
				return fail(409, {
					error: `${result.warning} Eintragen geht trotzdem – in der App von Mama oder Papa.`
				});
			}
			if (result === 'unknown' || result === 'inactive') {
				return fail(400, { error: 'Das Medikament ist heute nicht dran.' });
			}
			return { saved: true };
		} catch (e) {
			if (e instanceof FormError) return fail(403, { error: e.message });
			throw e;
		}
	},
	undo: async (event) => {
		try {
			const { family } = await caregiver(event);
			const form = await event.request.formData();
			await undoDose(family, raw(form, 'id'));
			return { saved: true };
		} catch (e) {
			if (e instanceof FormError) return fail(403, { error: e.message });
			throw e;
		}
	}
};
