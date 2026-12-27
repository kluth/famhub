import type { PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { boards, listStops } from '#lib/server/departures.js';
import { listParcels } from '#lib/server/parcels.js';
import { todayFor } from '#lib/server/today.js';
import { addDays } from '#lib/chores/schedule.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('travel'));
	const [stops, parcels] = await Promise.all([listStops(family.id), listParcels(family.id)]);
	const today = todayFor(family);
	return {
		today,
		tomorrow: addDays(today, 1),
		boards: await boards(stops, 2500),
		parcels: parcels.map((p) => ({
			id: p.id,
			carrier: p.carrier,
			// Geschenke am Tablet ohne Inhalt und ohne Empfänger
			label: p.gift ? null : p.label,
			memberId: p.gift ? null : p.memberId,
			status: p.status,
			statusText: p.statusText,
			expectedFrom: p.expectedFrom,
			expectedTo: p.expectedTo
		}))
	};
};
