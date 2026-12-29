import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { reserveByToken, wishListByToken } from '#lib/server/surprises.js';
import { greetByToken } from '#lib/server/birthday.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { formFail, raw, str } from '#lib/server/validation.js';

/** Raten von Links und Reservieren in Schleife bremsen */
const limiter = new RateLimiter(30, 60 * 60_000);

/** Wunschzettel für Verwandte ohne Konto: nur über den geheimen Link der Eltern */
export const load: PageServerLoad = async (event) => {
	event.setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	if (!limiter.consume(event.getClientAddress())) error(429, 'Bitte später nochmal versuchen.');
	const list = await wishListByToken(event.params.token);
	if (!list) error(404, 'Diesen Wunschzettel gibt es nicht (mehr).');
	return {
		name: list.owner.displayName,
		hasBirthday: !!list.owner.birthday,
		avatar: list.owner.avatar,
		wishes: list.wishes
			.filter((w) => !w.receivedAt)
			.map((w) => ({
				id: w.id,
				title: w.title,
				note: w.note,
				url: w.url && /^https?:\/\//.test(w.url) ? w.url : null,
				favorite: w.favorite,
				// Wer reserviert hat, sehen Verwandte nicht – nur, dass es weg ist
				taken: !!(w.reservedBy || w.reservedName)
			}))
	};
};

export const actions: Actions = {
	greet: async (event) => {
		if (!limiter.consume(event.getClientAddress())) {
			return fail(429, { error: 'Bitte später nochmal versuchen.' });
		}
		const form = await event.request.formData();
		try {
			await greetByToken(event.params.token, raw(form, 'fromName'), raw(form, 'text'));
			return { greeted: true };
		} catch (e) {
			return formFail(e);
		}
	},
	reserve: async (event) => {
		if (!limiter.consume(event.getClientAddress())) {
			return fail(429, { error: 'Bitte später nochmal versuchen.' });
		}
		const form = await event.request.formData();
		try {
			const name = str(form, 'name', { label: 'Dein Name', max: 40 });
			await reserveByToken(event.params.token, raw(form, 'id'), name);
			return { reserved: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
