import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { todayFor } from '#lib/server/today.js';
import { raw } from '#lib/server/validation.js';
import { getWeather } from '#lib/server/weather.js';
import { dosesToday, giveDose, pollenForecast, undoDose } from '#lib/server/health.js';
import { liveKey } from '#lib/live-topics.js';
import { pollenDays } from '#lib/health.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('health'), liveKey('members'));
	const today = todayFor(family);
	const [meds, people, forecast, weather] = await Promise.all([
		dosesToday(family),
		listFamilyMembers(family.id),
		pollenForecast(family.pollenRegion),
		getWeather(family.latitude, family.longitude, family.timezone)
	]);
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
				given: meds.doses.filter((d) => d.medicationId === m.id).map((d) => d.time)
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

export const actions: Actions = {
	/** Abhaken geht auch ohne Anmeldung (Babysitter); angemeldet wird die Person vermerkt */
	give: async (event) => {
		const { family, device } = requireDevice(event);
		const form = await event.request.formData();
		const actor = await getKioskMember(device);
		const result = await giveDose(family, {
			medicationId: raw(form, 'medicationId'),
			time: raw(form, 'time') || null,
			givenBy: actor?.id ?? null
		});
		if (result === 'unknown' || result === 'inactive') {
			return fail(400, { error: 'Das Medikament ist heute nicht dran.' });
		}
		return { saved: true };
	},
	undo: async (event) => {
		const { family } = requireDevice(event);
		const form = await event.request.formData();
		await undoDose(family, raw(form, 'id'));
		return { saved: true };
	}
};
