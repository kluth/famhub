import { createHash } from 'node:crypto';
import {
	GOOGLE_AUTH_URL,
	GOOGLE_CLIENT_ID,
	GOOGLE_CLIENT_SECRET,
	GOOGLE_REVOKE_URL,
	GOOGLE_TOKEN_URL
} from '$app/env/private';

export const GOOGLE_SCOPES = [
	'openid',
	'email',
	'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
	'https://www.googleapis.com/auth/calendar.events'
];

export function googleConfigured() {
	return !!GOOGLE_CLIENT_ID && !!GOOGLE_CLIENT_SECRET;
}

export function pkceChallenge(verifier: string) {
	return createHash('sha256').update(verifier).digest('base64url');
}

export function authorizationUrl(opts: { state: string; verifier: string; redirectUri: string }) {
	const url = new URL(GOOGLE_AUTH_URL);
	url.search = new URLSearchParams({
		client_id: GOOGLE_CLIENT_ID ?? '',
		redirect_uri: opts.redirectUri,
		response_type: 'code',
		scope: GOOGLE_SCOPES.join(' '),
		access_type: 'offline',
		// Nur so liefert Google zuverlässig ein Refresh-Token
		prompt: 'consent',
		include_granted_scopes: 'true',
		state: opts.state,
		code_challenge: pkceChallenge(opts.verifier),
		code_challenge_method: 'S256'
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

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
	const res = await fetch(GOOGLE_TOKEN_URL, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			client_id: GOOGLE_CLIENT_ID ?? '',
			client_secret: GOOGLE_CLIENT_SECRET ?? '',
			...params
		}),
		signal: AbortSignal.timeout(15_000)
	});
	const body = (await res.json().catch(() => ({}))) as TokenResponse & { error?: string };
	if (!res.ok || !body.access_token) {
		const reconnect = body.error === 'invalid_grant';
		throw new GoogleAuthError(
			reconnect
				? 'Google-Zugriff abgelaufen oder widerrufen – bitte neu verbinden.'
				: `Google-Anmeldung fehlgeschlagen (${body.error ?? res.status})`,
			reconnect
		);
	}
	return body;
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
