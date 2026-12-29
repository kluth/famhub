import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { answerInvite, guestByToken } from '#lib/server/parties.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { formFail } from '#lib/server/validation.js';
import { dayLabel } from '#lib/knowledge.js';
import { todayFor } from '#lib/server/today.js';

/** Raten von Links bremsen */
const limiter = new RateLimiter(30, 60 * 60_000);

/** Zusage für die Eltern eines Gastkindes – ohne Konto, nur das eigene Kind */
export const load: PageServerLoad = async (event) => {
	event.setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	if (!limiter.consume(event.getClientAddress())) error(429, 'Bitte später nochmal versuchen.');
	const found = await guestByToken(event.params.token);
	if (!found) error(404, 'Diesen Link gibt es nicht (mehr).');
	const { guest, party, family } = found;
	return {
		guest: {
			name: guest.name,
			rsvp: guest.rsvp,
			allergies: guest.allergies,
			pickupBy: guest.pickupBy,
			pickupAt: guest.pickupAt,
			contact: guest.contact
		},
		party: {
			title: party.title,
			when: dayLabel(party.day, todayFor(family)),
			startTime: party.startTime,
			endTime: party.endTime,
			place: party.place
		},
		family: family.name
	};
};

export const actions: Actions = {
	answer: async (event) => {
		if (!limiter.consume(event.getClientAddress())) {
			return fail(429, { error: 'Bitte später nochmal versuchen.' });
		}
		const form = await event.request.formData();
		try {
			return { answered: await answerInvite(event.params.token, form) };
		} catch (e) {
			return formFail(e);
		}
	}
};
