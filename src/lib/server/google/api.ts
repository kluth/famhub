import { eq } from 'drizzle-orm';
import { GOOGLE_CALENDAR_API_URL } from '$app/env/private';
import { db } from '../db/index.js';
import { googleAccounts, type GoogleAccount } from '../db/schema.js';
import { TokenKeyError, decryptToken, encryptToken, isLegacyToken } from './crypto.js';
import type { GoogleEvent } from './map.js';
import { GoogleAuthError, refreshAccessToken } from './oauth.js';

export class GoogleApiError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

export type GoogleCalendarEntry = {
	id: string;
	summary: string;
	summaryOverride?: string;
	backgroundColor?: string;
	accessRole: 'freeBusyReader' | 'reader' | 'writer' | 'owner';
	primary?: boolean;
};

type RequestOptions = {
	method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
	query?: Record<string, string>;
	body?: unknown;
};

/** Zugriff auf die Calendar-API im Namen eines verbundenen Kontos. */
export class GoogleClient {
	private accessToken: string | null;
	private expiresAt: number;

	constructor(private readonly account: GoogleAccount) {
		this.accessToken = account.accessToken;
		this.expiresAt = account.accessTokenExpiresAt?.getTime() ?? 0;
	}

	private async token(force = false): Promise<string> {
		if (!force && this.accessToken && this.expiresAt - Date.now() > 60_000) return this.accessToken;
		let refreshToken: string;
		try {
			refreshToken = await decryptToken(this.account.refreshToken);
		} catch (e) {
			if (!(e instanceof TokenKeyError)) throw e;
			// z. B. ein Token im alten Format, aber das Client-Secret wurde inzwischen geändert
			throw new GoogleAuthError('Google-Zugriff nicht mehr lesbar – bitte neu verbinden.', true);
		}
		const tokens = await refreshAccessToken(refreshToken);
		this.accessToken = tokens.access_token;
		this.expiresAt = Date.now() + tokens.expires_in * 1000;
		await db
			.update(googleAccounts)
			.set({
				accessToken: this.accessToken,
				accessTokenExpiresAt: new Date(this.expiresAt),
				// Altes Format auf den Server-Schlüssel umstellen
				...(isLegacyToken(this.account.refreshToken)
					? { refreshToken: await encryptToken(refreshToken) }
					: {})
			})
			.where(eq(googleAccounts.id, this.account.id));
		return this.accessToken;
	}

	async request<T>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
		const url = new URL(GOOGLE_CALENDAR_API_URL + path);
		if (opts.query) for (const [k, v] of Object.entries(opts.query)) url.searchParams.set(k, v);
		const res = await fetch(url, {
			method: opts.method ?? 'GET',
			headers: {
				authorization: `Bearer ${await this.token(retried)}`,
				...(opts.body ? { 'content-type': 'application/json' } : {})
			},
			body: opts.body ? JSON.stringify(opts.body) : undefined,
			signal: AbortSignal.timeout(20_000)
		});
		if (res.status === 401 && !retried) return this.request<T>(path, opts, true);
		if (res.status === 204) return undefined as T;
		const body = (await res.json().catch(() => null)) as
			(T & { error?: { message?: string } }) | null;
		if (!res.ok) {
			throw new GoogleApiError(
				body?.error?.message ?? `Google-API-Fehler ${res.status}`,
				res.status
			);
		}
		return body as T;
	}

	async listCalendars(): Promise<GoogleCalendarEntry[]> {
		const items: GoogleCalendarEntry[] = [];
		let pageToken: string | undefined;
		do {
			const page = await this.request<{ items?: GoogleCalendarEntry[]; nextPageToken?: string }>(
				'/users/me/calendarList',
				{ query: { maxResults: '250', ...(pageToken ? { pageToken } : {}) } }
			);
			items.push(...(page.items ?? []));
			pageToken = page.nextPageToken;
		} while (pageToken);
		return items;
	}

	/** Alle Termine im Zeitfenster; Serien werden in Einzeltermine aufgelöst. */
	async listEvents(calendarId: string, timeMin: Date, timeMax: Date): Promise<GoogleEvent[]> {
		const items: GoogleEvent[] = [];
		let pageToken: string | undefined;
		let pages = 0;
		do {
			const page = await this.request<{ items?: GoogleEvent[]; nextPageToken?: string }>(
				`/calendars/${encodeURIComponent(calendarId)}/events`,
				{
					query: {
						singleEvents: 'true',
						showDeleted: 'false',
						maxResults: '250',
						timeMin: timeMin.toISOString(),
						timeMax: timeMax.toISOString(),
						...(pageToken ? { pageToken } : {})
					}
				}
			);
			items.push(...(page.items ?? []));
			pageToken = page.nextPageToken;
		} while (pageToken && ++pages < 40);
		return items;
	}

	insertEvent(calendarId: string, body: unknown) {
		return this.request<GoogleEvent>(`/calendars/${encodeURIComponent(calendarId)}/events`, {
			method: 'POST',
			body
		});
	}

	patchEvent(calendarId: string, eventId: string, body: unknown) {
		return this.request<GoogleEvent>(
			`/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
			{ method: 'PATCH', body }
		);
	}

	async deleteEvent(calendarId: string, eventId: string) {
		try {
			await this.request<void>(
				`/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
				{ method: 'DELETE' }
			);
		} catch (e) {
			// Schon weg – auch gut
			if (e instanceof GoogleApiError && (e.status === 404 || e.status === 410)) return;
			throw e;
		}
	}
}
