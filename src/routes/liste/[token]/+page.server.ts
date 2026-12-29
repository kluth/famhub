import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { addByToken, sharedListByToken, takeByToken } from '#lib/server/shared-lists.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { formFail, raw, str } from '#lib/server/validation.js';
import { localDate } from '#lib/time.js';

/** Raten von Links und Eintragen in Schleife bremsen */
const limiter = new RateLimiter(40, 60 * 60_000);
const today = () => localDate(new Date(), 'Europe/Berlin');

/** Liste per Link für andere Haushalte: ohne Konto, nur mit dem geheimen Link */
export const load: PageServerLoad = async (event) => {
	event.setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	if (!limiter.consume(event.getClientAddress())) error(429, 'Bitte später nochmal versuchen.');
	const list = await sharedListByToken(event.params.token, today());
	if (!list) error(404, 'Diese Liste gibt es nicht (mehr).');
	return {
		title: list.title,
		note: list.note,
		expiresOn: list.expiresOn,
		othersAdd: list.othersAdd,
		items: list.items.map((i) => ({ id: i.id, text: i.text, takenBy: i.takenBy }))
	};
};

export const actions: Actions = {
	take: async (event) => {
		if (!limiter.consume(event.getClientAddress())) {
			return fail(429, { error: 'Bitte später nochmal versuchen.' });
		}
		const form = await event.request.formData();
		try {
			const name = str(form, 'name', { label: 'Dein Name', max: 40 });
			await takeByToken(event.params.token, raw(form, 'id'), name, today());
			return { saved: 'Eingetragen – danke!' };
		} catch (e) {
			return formFail(e);
		}
	},
	add: async (event) => {
		if (!limiter.consume(event.getClientAddress())) {
			return fail(429, { error: 'Bitte später nochmal versuchen.' });
		}
		const form = await event.request.formData();
		try {
			const name = str(form, 'name', { label: 'Dein Name', max: 40 });
			await addByToken(event.params.token, raw(form, 'text'), name, today());
			return { saved: 'Ergänzt – danke!' };
		} catch (e) {
			return formFail(e);
		}
	}
};
