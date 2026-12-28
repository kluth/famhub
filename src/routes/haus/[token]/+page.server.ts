import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { checkSitterTask, sitterView } from '#lib/server/handover.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { formFail } from '#lib/server/validation.js';

const limiter = new RateLimiter(60, 60 * 60_000);

/** Haussitter ohne Konto (P16): nur die Aufgaben von heute */
export const load: PageServerLoad = async (event) => {
	event.setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	if (!limiter.consume(event.getClientAddress())) error(429, 'Bitte später nochmal versuchen.');
	const view = await sitterView(event.params.token);
	if (!view) error(404, 'Diesen Link gibt es nicht (mehr).');
	return view;
};

export const actions: Actions = {
	done: async (event) => {
		if (!limiter.consume(event.getClientAddress())) {
			return fail(429, { error: 'Bitte später nochmal versuchen.' });
		}
		const form = await event.request.formData();
		try {
			await checkSitterTask(event.params.token, form);
			return { saved: 'Danke! Die Familie weiß Bescheid.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
