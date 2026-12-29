import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { currentTrip, endTrip, startTrip } from '#lib/server/trip.js';
import { todayFor } from '#lib/server/today.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { tripPhase } from '#lib/trip.js';

/** „Wir sind verreist“ (P16) */
export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('family'));
	const today = todayFor(family);
	const trip = await currentTrip(family.id, today);
	return {
		today,
		trip: trip && {
			id: trip.id,
			fromDay: trip.fromDay,
			toDay: trip.toDay,
			screen: trip.screen,
			basket: trip.basket,
			phase: tripPhase(trip, today)
		}
	};
};

export const actions: Actions = {
	start: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			await startTrip(family, member, form);
			return { saved: 'Gute Reise! FamHub passt auf.' };
		} catch (e) {
			return formFail(e);
		}
	},
	end: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await endTrip(family, raw(form, 'id'));
		return { saved: 'Reise beendet.' };
	}
};
