import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { safeEqual } from '#lib/server/crypto.js';
import { saveAccount } from '#lib/server/google-accounts.js';
import { emailFromIdToken, exchangeCode, GoogleAuthError } from '#lib/server/google/oauth.js';
import { OAUTH_COOKIE, callbackUrl } from '../oauth-cookie.js';

function back(error?: string): never {
	redirect(
		303,
		`/app/calendar/settings${error ? `?error=${encodeURIComponent(error)}` : '?connected=1'}`
	);
}

export const GET: RequestHandler = async (event) => {
	const { family, member } = requireParent(event);
	const cookie = event.cookies.get(OAUTH_COOKIE) ?? '';
	event.cookies.delete(OAUTH_COOKIE, {
		path: '/app/calendar/google',
		secure: event.url.protocol === 'https:'
	});
	const [state, verifier] = cookie.split('.');
	const params = event.url.searchParams;

	if (params.get('error'))
		back(
			params.get('error') === 'access_denied'
				? 'Abgebrochen.'
				: 'Google hat die Anmeldung abgelehnt.'
		);
	const code = params.get('code');
	if (!code || !state || !verifier || !safeEqual(state, params.get('state') ?? '')) {
		back('Die Anmeldung ist abgelaufen. Bitte noch einmal versuchen.');
	}

	try {
		const tokens = await exchangeCode(code, verifier, callbackUrl(event.url));
		const email = emailFromIdToken(tokens.id_token);
		if (!tokens.refresh_token || !email) {
			back('Google hat keinen dauerhaften Zugriff erteilt. Bitte noch einmal verbinden.');
		}
		await saveAccount({
			familyId: family.id,
			memberId: member.id,
			email,
			refreshToken: tokens.refresh_token,
			accessToken: tokens.access_token,
			expiresIn: tokens.expires_in
		});
	} catch (e) {
		if (e instanceof GoogleAuthError) back(e.message);
		throw e;
	}
	back();
};
