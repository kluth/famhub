import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { redeemChildLink } from '#lib/server/child-phone.js';
import { secureCookies, setSessionCookie } from '#lib/server/auth.js';
import { RateLimiter } from '#lib/server/rate-limit.js';

const limiter = new RateLimiter(20, 60 * 60_000);

/** Kind scannt den QR-Code der Eltern: das Handy wird als Kind angemeldet (P18) */
export const GET: RequestHandler = async (event) => {
	if (!limiter.consume(event.getClientAddress())) error(429, 'Bitte später nochmal versuchen.');
	const result = await redeemChildLink(event.params.token);
	if (!result) error(404, 'Dieser Link ist schon benutzt oder ungültig. Bitte die Eltern fragen.');
	setSessionCookie(
		event.cookies,
		result.session.token,
		result.session.expiresAt,
		secureCookies(event.url)
	);
	redirect(303, '/app');
};
