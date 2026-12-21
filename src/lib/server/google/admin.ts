import { sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { googleAccounts } from '../db/schema.js';
import { FormError } from '../validation.js';
import { rescheduleCalendarSync } from '../calendar-sync.js';
import {
	ClientFileError,
	GOOGLE_CLIENT_ID_SUFFIX,
	isValidClientId,
	isValidClientSecret,
	maskSecret,
	parseClientFile,
	redirectUriProblem
} from './client-file.js';
import {
	DEFAULT_SYNC_MINUTES,
	SYNC_MINUTE_OPTIONS,
	getGoogleConfig,
	removeGoogleConfig,
	saveGoogleConfig
} from './config.js';
import { verifyClient } from './oauth.js';

/** Was die Server-Administration über den Google-Zugang anzeigt – ohne das Secret selbst. */
export async function googleOverview(redirectUri: string) {
	const config = await getGoogleConfig();
	const [stats] = await db
		.select({
			accounts: sql<number>`count(*)::int`,
			failing: sql<number>`count(*) filter (where ${googleAccounts.lastError} is not null)::int`,
			families: sql<number>`count(distinct ${googleAccounts.familyId})::int`
		})
		.from(googleAccounts);
	return {
		configured: config !== null,
		clientId: config?.clientId ?? '',
		secretHint: config ? maskSecret(config.clientSecret) : '',
		unusualClientId: !!config && !config.clientId.endsWith(GOOGLE_CLIENT_ID_SUFFIX),
		published: config?.published ?? false,
		syncMinutes: config?.syncMinutes ?? DEFAULT_SYNC_MINUTES,
		syncOptions: [...SYNC_MINUTE_OPTIONS],
		redirectUri,
		redirectProblem: redirectUriProblem(redirectUri),
		stats
	};
}

const MAX_FILE_BYTES = 20_000;

/**
 * Zugangsdaten aus dem Formular übernehmen: entweder die heruntergeladene JSON-Datei oder
 * Client-ID und Secret von Hand. Ein leeres Secret behält das gespeicherte (gleiche Client-ID).
 * Google prüft die Daten, bevor sie gespeichert werden.
 */
export async function saveCredentials(form: FormData, redirectUri: string) {
	const current = await getGoogleConfig();
	const warnings: string[] = [];
	let clientId: string;
	let clientSecret: string;

	const file = form.get('file');
	if (file instanceof File && file.size > 0) {
		if (file.size > MAX_FILE_BYTES) throw new FormError('Die Datei ist zu groß.', 'file');
		try {
			const parsed = parseClientFile(await file.text());
			clientId = parsed.clientId;
			clientSecret = parsed.clientSecret;
			if (parsed.redirectUris.length && !parsed.redirectUris.includes(redirectUri)) {
				warnings.push(
					`In der Datei fehlt die Weiterleitungs-URI ${redirectUri}. Trag sie in der Google Cloud Console beim Client ein, sonst schlägt das Verbinden fehl.`
				);
			}
		} catch (e) {
			if (e instanceof ClientFileError) throw new FormError(e.message, 'file');
			throw e;
		}
	} else {
		const id = form.get('clientId');
		const secret = form.get('clientSecret');
		clientId = typeof id === 'string' ? id.trim() : '';
		clientSecret = typeof secret === 'string' ? secret.trim() : '';
		if (!clientId)
			throw new FormError('Client-ID fehlt – oder die JSON-Datei auswählen.', 'clientId');
		if (!isValidClientId(clientId)) {
			throw new FormError('Die Client-ID sieht nicht richtig aus.', 'clientId');
		}
		if (!clientSecret && current?.clientId === clientId) clientSecret = current.clientSecret;
		if (!clientSecret) throw new FormError('Client-Secret fehlt.', 'clientSecret');
		if (!isValidClientSecret(clientSecret)) {
			throw new FormError('Das Client-Secret sieht nicht richtig aus.', 'clientSecret');
		}
	}

	const check = await verifyClient({ clientId, clientSecret }, redirectUri);
	if (!check.ok && check.reason === 'rejected') {
		throw new FormError(
			'Google kennt diese Zugangsdaten nicht. Prüfe Client-ID und Client-Secret (am einfachsten die JSON-Datei neu herunterladen).'
		);
	}
	if (!check.ok && check.reason === 'redirect') {
		warnings.push(
			`Google kennt die Weiterleitungs-URI ${redirectUri} für diesen Client noch nicht. Trag sie in der Google Cloud Console ein.`
		);
	}
	if (!check.ok && check.reason === 'unreachable') {
		warnings.push(
			'Google war gerade nicht erreichbar – die Daten sind gespeichert, aber ungeprüft.'
		);
	}

	await saveGoogleConfig({
		clientId,
		clientSecret,
		published: current?.published ?? false,
		syncMinutes: current?.syncMinutes ?? DEFAULT_SYNC_MINUTES
	});
	await rescheduleCalendarSync();
	return { warnings, changedClient: !!current && current.clientId !== clientId };
}

export async function saveOptions(form: FormData) {
	const current = await getGoogleConfig();
	if (!current) throw new FormError('Zuerst Client-ID und Client-Secret eintragen.');
	const minutes = Number(form.get('syncMinutes'));
	if (!(SYNC_MINUTE_OPTIONS as readonly number[]).includes(minutes)) {
		throw new FormError('Ungültiger Abstand für den Abgleich.', 'syncMinutes');
	}
	await saveGoogleConfig({
		...current,
		published: form.get('published') === 'on',
		syncMinutes: minutes
	});
	await rescheduleCalendarSync();
}

export async function removeCredentials() {
	await removeGoogleConfig();
}
