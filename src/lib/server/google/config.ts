import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } from '$app/env/private';
import { getSetting, setSetting } from '../settings.js';

/**
 * Google-Zugang des Servers. Der Server-Admin trägt ihn in der Server-Administration ein;
 * er liegt in `server_settings` und wird nie an den Browser geschickt.
 */
export type GoogleConfig = {
	clientId: string;
	clientSecret: string;
	/** Die Google-App ist „In Produktion“: Freigaben laufen nicht mehr nach 7 Tagen ab. */
	published: boolean;
	/** Abstand des automatischen Abgleichs */
	syncMinutes: number;
};

export const SYNC_MINUTE_OPTIONS = [1, 2, 5, 10, 15, 30, 60] as const;
export const DEFAULT_SYNC_MINUTES = 5;

const KEY = 'google';

function normalize(value: unknown): GoogleConfig | null {
	if (!value || typeof value !== 'object') return null;
	const v = value as Partial<GoogleConfig>;
	if (typeof v.clientId !== 'string' || typeof v.clientSecret !== 'string') return null;
	if (!v.clientId || !v.clientSecret) return null;
	const minutes = Number(v.syncMinutes);
	return {
		clientId: v.clientId,
		clientSecret: v.clientSecret,
		published: v.published === true,
		syncMinutes: (SYNC_MINUTE_OPTIONS as readonly number[]).includes(minutes)
			? minutes
			: DEFAULT_SYNC_MINUTES
	};
}

async function load(): Promise<GoogleConfig | null> {
	const stored = await getSetting(KEY);
	// Auch „entfernt“ ist gespeichert (null), damit die alte .env nicht wieder übernommen wird
	if (stored !== null) return normalize(JSON.parse(stored));
	// Früher stand der Zugang in der .env: einmalig übernehmen, danach gilt die Oberfläche
	if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
		const imported: GoogleConfig = {
			clientId: GOOGLE_CLIENT_ID,
			clientSecret: GOOGLE_CLIENT_SECRET,
			published: false,
			syncMinutes: DEFAULT_SYNC_MINUTES
		};
		await setSetting(KEY, JSON.stringify(imported));
		console.log(
			'Google-Zugang aus der Umgebung übernommen – ab jetzt in der Server-Administration.'
		);
		return imported;
	}
	return null;
}

let cache: Promise<GoogleConfig | null> | null = null;

/** Aktueller Google-Zugang oder null, wenn keiner eingerichtet ist. */
export function getGoogleConfig(): Promise<GoogleConfig | null> {
	cache ??= load().catch((e: unknown) => {
		cache = null;
		throw e;
	});
	return cache;
}

export async function googleConfigured() {
	return (await getGoogleConfig()) !== null;
}

export async function saveGoogleConfig(config: GoogleConfig) {
	await setSetting(KEY, JSON.stringify(config));
	cache = Promise.resolve(config);
}

export async function removeGoogleConfig() {
	await setSetting(KEY, 'null');
	cache = Promise.resolve(null);
}
