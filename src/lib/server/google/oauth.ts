import { createHash } from 'node:crypto';
import { GOOGLE_AUTH_URL, GOOGLE_REVOKE_URL, GOOGLE_TOKEN_URL } from '$app/env/private';
import { getGoogleConfig, type GoogleConfig } from './config.js';

export { googleConfigured } from './config.js';

export const PHOTOS_SCOPE = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';

export const GOOGLE_SCOPES = [
	'openid',
	'email',
	'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
	'https://www.googleapis.com/auth/calendar.events'
];

export function pkceChallenge(verifier: string) {
	return createHash('sha256').update(verifier).digest('base64url');
}

export function authorizationUrl(
	config: Pick<GoogleConfig, 'clientId'>,
	opts: {
		state: string;
		verifier: string;
		redirectUri: string;
		loginHint?: string;
		/** Nur Google Fotos (Auswahl): einmaliger Zugriff, kein Refresh-Token, kein Kalender */
		photos?: boolean;
	}
) {
	const url = new URL(GOOGLE_AUTH_URL);
	url.search = new URLSearchParams({
		client_id: config.clientId,
		redirect_uri: opts.redirectUri,
		response_type: 'code',
		...(opts.photos
			? {
					scope: PHOTOS_SCOPE,
					access_type: 'online',
					prompt: 'select_account'
				}
			: {
					scope: GOOGLE_SCOPES.join(' '),
					access_type: 'offline',
					// Nur so liefert Google zuverlässig ein Refresh-Token
					prompt: 'consent',
					include_granted_scopes: 'true'
				}),
		state: opts.state,
		code_challenge: pkceChallenge(opts.verifier),
		code_challenge_method: 'S256',
		// Beim Neu-Verbinden gleich das richtige Konto vorschlagen
		...(opts.loginHint ? { login_hint: opts.loginHint } : {})
	}).toString();
	return url.toString();
}

export type TokenResponse = {
	access_token: string;
	expires_in: number;
	refresh_token?: string;
	id_token?: string;
	scope?: string;
};

export class GoogleAuthError extends Error {
	constructor(
		message: string,
		/** true, wenn das Konto neu verbunden werden muss (Token widerrufen/abgelaufen) */
		readonly reconnect: boolean
	) {
		super(message);
	}
}

type TokenError = { error?: string; error_description?: string };

async function postToken(
	credentials: Pick<GoogleConfig, 'clientId' | 'clientSecret'>,
	params: Record<string, string>
) {
	const res = await fetch(GOOGLE_TOKEN_URL, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			client_id: credentials.clientId,
			client_secret: credentials.clientSecret,
			...params
		}),
		signal: AbortSignal.timeout(15_000)
	});
	const body = (await res.json().catch(() => ({}))) as TokenResponse & TokenError;
	return { res, body };
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
	const config = await getGoogleConfig();
	if (!config) {
		throw new GoogleAuthError(
			'Google ist auf diesem Server nicht mehr eingerichtet. Der Server-Admin kann das in der Server-Administration nachholen.',
			false
		);
	}
	const { res, body } = await postToken(config, params);
	if (!res.ok || !body.access_token) {
		const reconnect = body.error === 'invalid_grant';
		const wrongClient = body.error === 'invalid_client' || body.error === 'unauthorized_client';
		throw new GoogleAuthError(
			reconnect
				? 'Google-Zugriff abgelaufen oder widerrufen – bitte neu verbinden.'
				: wrongClient
					? 'Google lehnt den Zugang des Servers ab. Der Server-Admin muss Client-ID und Client-Secret in der Server-Administration prüfen.'
					: `Google-Anmeldung fehlgeschlagen (${body.error ?? res.status})`,
			reconnect
		);
	}
	return body;
}

export type ClientCheck =
	{ ok: true } | { ok: false; reason: 'rejected' | 'redirect' | 'unreachable'; detail?: string };

/**
 * Prüft Client-ID und Secret, ohne dass sich jemand anmelden muss: Google beantwortet einen
 * Token-Tausch mit einem erfundenen Code mit „invalid_client“, wenn der Client oder das Secret
 * nicht stimmt, sonst mit „invalid_grant“ (Code ungültig).
 */
export async function verifyClient(
	credentials: Pick<GoogleConfig, 'clientId' | 'clientSecret'>,
	redirectUri: string
): Promise<ClientCheck> {
	try {
		const { body } = await postToken(credentials, {
			grant_type: 'authorization_code',
			code: 'famhub-pruefung',
			redirect_uri: redirectUri
		});
		if (body.error === 'invalid_client' || body.error === 'unauthorized_client') {
			return { ok: false, reason: 'rejected', detail: body.error_description };
		}
		if (body.error === 'redirect_uri_mismatch') {
			return { ok: false, reason: 'redirect', detail: body.error_description };
		}
		return { ok: true };
	} catch (e) {
		return { ok: false, reason: 'unreachable', detail: (e as Error).message };
	}
}

export function exchangeCode(code: string, verifier: string, redirectUri: string) {
	return tokenRequest({
		grant_type: 'authorization_code',
		code,
		code_verifier: verifier,
		redirect_uri: redirectUri
	});
}

export function refreshAccessToken(refreshToken: string) {
	return tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken });
}

/** E-Mail aus dem ID-Token. Das Token kommt direkt vom Token-Endpunkt (TLS), daher ohne Signaturprüfung. */
export function emailFromIdToken(idToken: string | undefined): string | null {
	if (!idToken) return null;
	try {
		const payload = JSON.parse(
			Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8')
		) as {
			email?: string;
		};
		return payload.email ?? null;
	} catch {
		return null;
	}
}

export async function revokeToken(token: string) {
	await fetch(GOOGLE_REVOKE_URL, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ token }),
		signal: AbortSignal.timeout(10_000)
	}).catch(() => undefined);
}
