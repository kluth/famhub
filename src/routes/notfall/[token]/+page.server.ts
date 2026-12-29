import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { answerEmergency, emergencyByToken, whenLabel } from '#lib/server/emergency.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { todayFor } from '#lib/server/today.js';
import { formFail } from '#lib/server/validation.js';

const limiter = new RateLimiter(60, 60 * 60_000);

/** Notfall-Betreuung ohne Konto (P16): zu- oder absagen */
export const load: PageServerLoad = async (event) => {
	event.setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	if (!limiter.consume(event.getClientAddress())) error(429, 'Bitte später nochmal versuchen.');
	const found = await emergencyByToken(event.params.token);
	if (!found) error(404, 'Diesen Link gibt es nicht (mehr).');
	const { recipient, request, family } = found;
	return {
		name: recipient.name,
		family: family.name,
		children: found.children,
		when: whenLabel(request.day, todayFor(family)),
		fromTime: request.fromTime,
		toTime: request.toTime,
		message: request.message,
		answer: recipient.answer,
		mine: request.takenBy === recipient.id,
		taken: !!request.takenBy && request.takenBy !== recipient.id
	};
};

export const actions: Actions = {
	answer: async (event) => {
		if (!limiter.consume(event.getClientAddress())) {
			return fail(429, { error: 'Bitte später nochmal versuchen.' });
		}
		const form = await event.request.formData();
		try {
			const result = await answerEmergency(event.params.token, form.get('yes') === '1');
			return {
				saved:
					result === 'yes'
						? 'Danke! Die Familie weiß Bescheid.'
						: result === 'late'
							? 'Danke – jemand anderes war schneller, es ist schon geregelt.'
							: 'Danke für die Rückmeldung.'
			};
		} catch (e) {
			return formFail(e);
		}
	}
};
