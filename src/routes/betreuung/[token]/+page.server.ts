import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { acceptCare, careRequestByToken } from '#lib/server/holiday-care.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { formFail } from '#lib/server/validation.js';
import { careDayLabel } from '#lib/holiday-care.js';

/** Raten von Links und Ankreuzen in Schleife bremsen */
const limiter = new RateLimiter(30, 60 * 60_000);

/** Ferienbetreuung für Oma ohne Konto: nur die offenen Tage und Vornamen */
export const load: PageServerLoad = async (event) => {
	event.setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	if (!limiter.consume(event.getClientAddress())) error(429, 'Bitte später nochmal versuchen.');
	const found = await careRequestByToken(event.params.token);
	if (!found) error(404, 'Diesen Link gibt es nicht (mehr).');
	const names = new Map(found.children.map((c) => [c.id, c.displayName]));
	return {
		name: found.request.name,
		family: found.family.name,
		open: found.gaps.map((g) => ({
			day: g.day,
			label: careDayLabel(g.day),
			children: g.childIds.map((id) => ({ id, name: names.get(id) ?? '?' }))
		})),
		mine: [...new Set(found.mine.map((e) => e.day))].sort().map(careDayLabel)
	};
};

export const actions: Actions = {
	accept: async (event) => {
		if (!limiter.consume(event.getClientAddress())) {
			return fail(429, { error: 'Bitte später nochmal versuchen.' });
		}
		const form = await event.request.formData();
		try {
			const count = await acceptCare(
				event.params.token,
				form.getAll('pick').filter((v): v is string => typeof v === 'string')
			);
			return { accepted: count };
		} catch (e) {
			return formFail(e);
		}
	}
};
