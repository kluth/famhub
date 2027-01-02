import { GEOCODING_API_URL, WEATHER_API_URL } from '$app/env/private';
import { parseForecast, type ForecastResponse, type Weather } from './weather-parse.js';

export type { Weather };

export type GeocodingResult = {
	name: string;
	region: string | null;
	country: string | null;
	latitude: number;
	longitude: number;
	timezone: string | null;
};

const CACHE_TTL_MS = 15 * 60 * 1000;
/** Nach einem Fehler nicht sofort wieder anfragen (schont das Tageslimit der API). */
const ERROR_BACKOFF_MS = 5 * 60 * 1000;
/** Veraltete Daten bis zu dieser Dauer weiter anzeigen, falls die API ausfällt. */
const STALE_MAX_MS = 6 * 60 * 60 * 1000;

type CacheEntry = {
	data: Weather | null;
	fetchedAt: number;
	failedAt?: number;
	/** Seit wann es ohne Erfolg dazwischen scheitert */
	downSince?: number;
	pending?: Promise<Weather | null>;
};
const cache = new Map<string, CacheEntry>();

async function fetchForecast(lat: number, lon: number, timezone: string): Promise<Weather> {
	const url = new URL(WEATHER_API_URL);
	url.searchParams.set('latitude', lat.toFixed(3));
	url.searchParams.set('longitude', lon.toFixed(3));
	url.searchParams.set(
		'current',
		'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m'
	);
	url.searchParams.set(
		'daily',
		'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,wind_gusts_10m_max'
	);
	url.searchParams.set(
		'hourly',
		'temperature_2m,precipitation_probability,precipitation,weather_code,wind_gusts_10m'
	);
	url.searchParams.set('timezone', timezone);
	// Eine Woche: für Aufgaben mit Spielraum („irgendwann diese Woche“) den besten Tag finden
	url.searchParams.set('forecast_days', '7');

	const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
	if (!res.ok) throw new Error(`Wetter-API antwortet mit ${res.status}`);
	return parseForecast((await res.json()) as ForecastResponse);
}

/**
 * Wetter für einen Standort – mit Cache (15 min) pro gerundeter Koordinate,
 * sodass mehrere Geräte und Familien am selben Ort die API nur einmal abfragen.
 * Liefert null, wenn kein Standort gesetzt ist oder keine Daten verfügbar sind.
 */
export async function getWeather(
	lat: number | null,
	lon: number | null,
	timezone: string,
	now = Date.now()
): Promise<Weather | null> {
	if (lat === null || lon === null) return null;
	const key = `${lat.toFixed(2)},${lon.toFixed(2)},${timezone}`;
	const entry = cache.get(key);

	if (entry?.data && now - entry.fetchedAt < CACHE_TTL_MS) return entry.data;
	if (entry?.failedAt && now - entry.failedAt < ERROR_BACKOFF_MS) return staleOrNull(entry, now);
	if (entry?.pending) return entry.pending;

	const pending = fetchForecast(lat, lon, timezone)
		.then((data) => {
			cache.set(key, { data, fetchedAt: Date.now() });
			return data;
		})
		.catch((e: unknown) => {
			console.warn('Wetter konnte nicht geladen werden:', e instanceof Error ? e.message : e);
			const failed: CacheEntry = {
				data: entry?.data ?? null,
				fetchedAt: entry?.fetchedAt ?? 0,
				failedAt: Date.now(),
				downSince: entry?.downSince ?? Date.now()
			};
			cache.set(key, failed);
			return staleOrNull(failed, Date.now());
		});
	cache.set(key, {
		data: entry?.data ?? null,
		fetchedAt: entry?.fetchedAt ?? 0,
		downSince: entry?.downSince,
		pending
	});
	return pending;
}

function staleOrNull(entry: CacheEntry, now: number): Weather | null {
	return entry.data && now - entry.fetchedAt < STALE_MAX_MS ? entry.data : null;
}

/** Für den Verbindungswächter: zuletzt erfolgreich und ob es gerade scheitert */
export function weatherHealth(
	lat: number | null,
	lon: number | null,
	timezone: string
): { okAt: Date | null; error: string | null } | null {
	if (lat === null || lon === null) return null;
	const entry = cache.get(`${lat.toFixed(2)},${lon.toFixed(2)},${timezone}`);
	if (!entry) return null;
	const since = entry.fetchedAt || entry.downSince;
	return {
		okAt: since ? new Date(since) : null,
		error: entry.downSince ? 'Der Wetterdienst ist nicht erreichbar.' : null
	};
}

/** Nur für Tests */
export function clearWeatherCache() {
	cache.clear();
}

type GeocodingResponse = {
	results?: {
		name: string;
		latitude: number;
		longitude: number;
		country?: string;
		admin1?: string;
		timezone?: string;
	}[];
};

export async function searchLocation(query: string): Promise<GeocodingResult[]> {
	const url = new URL(GEOCODING_API_URL);
	url.searchParams.set('name', query);
	url.searchParams.set('count', '6');
	url.searchParams.set('language', 'de');
	url.searchParams.set('format', 'json');
	const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
	if (!res.ok) throw new Error(`Ortssuche antwortet mit ${res.status}`);
	const json = (await res.json()) as GeocodingResponse;
	return (json.results ?? []).map((r) => ({
		name: r.name,
		region: r.admin1 ?? null,
		country: r.country ?? null,
		latitude: r.latitude,
		longitude: r.longitude,
		timezone: r.timezone ?? null
	}));
}
