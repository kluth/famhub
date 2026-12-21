import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { PickerError, startPick } from '#lib/server/google/photos.js';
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

function backToPhotos(query: string): never {
	redirect(303, `/app/photos?${query}`);
}

/**
 * Google Fotos nutzt dieselbe Weiterleitungs-Adresse wie der Kalender (sie ist in der Google
 * Cloud Console schon eingetragen). Zweck steht im Cookie.
 */
async function photosCallback(
	event: Parameters<RequestHandler>[0],
	state: string,
	verifier: string
): Promise<never> {
	const { family, member } = requireFamilyMember(event);
	const params = event.url.searchParams;
	function fail(message: string): never {
		backToPhotos(`error=${encodeURIComponent(message)}`);
	}
	if (params.get('error')) {
		fail(
			params.get('error') === 'access_denied'
				? 'Abgebrochen.'
				: 'Google hat die Anmeldung abgelehnt.'
		);
	}
	const code = params.get('code');
	if (!code || !safeEqual(state, params.get('state') ?? '')) {
		fail('Die Anmeldung ist abgelaufen. Bitte noch einmal versuchen.');
	}
	let jobId: string;
	try {
		const tokens = await exchangeCode(code, verifier, callbackUrl(event.url));
		const job = await startPick({
			familyId: family.id,
			memberId: member.id,
			token: tokens.access_token
		});
		jobId = job.id;
	} catch (e) {
		if (e instanceof GoogleAuthError || e instanceof PickerError) fail(e.message);
		throw e;
	}
	backToPhotos(`pick=${encodeURIComponent(jobId)}`);
}

export const GET: RequestHandler = async (event) => {
	const cookie = event.cookies.get(OAUTH_COOKIE) ?? '';
	event.cookies.delete(OAUTH_COOKIE, {
		path: '/app/calendar/google',
		secure: event.url.protocol === 'https:'
	});
	const [state, verifier, purpose] = cookie.split('.');
	if (purpose === 'photos' && state && verifier) return photosCallback(event, state, verifier);
	const { family, member } = requireParent(event);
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
