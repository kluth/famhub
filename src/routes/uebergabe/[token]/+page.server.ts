import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { handoverBriefing } from '#lib/server/handover.js';
import { RateLimiter } from '#lib/server/rate-limit.js';

/** Raten von Links bremsen */
const limiter = new RateLimiter(60, 60 * 60_000);

/** Übergabe-Briefing ohne Konto (P16): nur lesen, nur im Zeitfenster */
export const load: PageServerLoad = async (event) => {
	event.setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	if (!limiter.consume(event.getClientAddress())) error(429, 'Bitte später nochmal versuchen.');
	const briefing = await handoverBriefing(event.params.token);
	if (!briefing) error(404, 'Diesen Link gibt es nicht (mehr).');
	return briefing;
};
