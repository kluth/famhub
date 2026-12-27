import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { redeemGuestLink } from '#lib/server/guests.js';
import { secureCookies, setSessionCookie } from '#lib/server/auth.js';
import { RateLimiter } from '#lib/server/rate-limit.js';

const limiter = new RateLimiter(20, 60 * 60_000);

/** Gast scannt den QR-Code: Handy wird angemeldet, der Link ist danach verbraucht */
export const GET: RequestHandler = async (event) => {
	if (!limiter.consume(event.getClientAddress())) error(429, 'Bitte später nochmal versuchen.');
	const result = await redeemGuestLink(event.params.token);
	if (!result)
		error(404, 'Dieser Gastzugang ist abgelaufen oder schon benutzt. Bitte neu anfragen.');
	setSessionCookie(
		event.cookies,
		result.session.token,
		result.session.expiresAt,
		secureCookies(event.url)
	);
	redirect(303, '/app');
};
