import { and, eq, inArray } from 'drizzle-orm';
import { MAP_GEOCODER_URL, MAP_TILE_URL } from '$app/env/private';
import { db } from './db/index.js';
import { families, placeGeocodes, type Family } from './db/schema.js';
import { getSetting, setSetting } from './settings.js';
import { publish } from './events.js';
import { FormError } from './validation.js';
import { eventsForDays } from './calendar.js';
import { todayFor } from './today.js';
import type { Viewer } from '#lib/calendar/filters.js';
import { localDate, localTime } from '#lib/time.js';
import {
	DEFAULT_ATTRIBUTION,
	distanceKm,
	geocoderProblem,
	placeKey,
	readAddresses,
	readGeocode,
	looksFar,
	tileTemplateProblem,
	tileUrl,
	viewbox,
	whenLabel,
	type AddressHit,
	type LatLon,
	type Place
} from '#lib/maps.js';

/**
 * Karten für Termine mit Ort. Die Orte sucht der Server bei OpenStreetMap (Nominatim) – höchstens
 * eine Anfrage pro Sekunde, jedes Ergebnis wird gespeichert. Die Kartenbilder holt ebenfalls der
 * Server und hält sie vor; Tablet und Handys laden sie nur von FamHub.
 */

const USER_AGENT = 'FamHub/1.0 (Familien-Dashboard, privat; github.com/kluth/famhub)';
/** Nicht Gefundenes nach so vielen Tagen noch einmal suchen */
const RETRY_DAYS = 30;

export type MapConfig = { tiles: string; geocoder: string; attribution: string };

export async function mapConfig(): Promise<MapConfig> {
	const [tiles, geocoder, attribution] = await Promise.all([
		getSetting('maps.tiles'),
		getSetting('maps.geocoder'),
		getSetting('maps.attribution')
	]);
	return {
		tiles: tiles || MAP_TILE_URL,
		geocoder: geocoder || MAP_GEOCODER_URL,
		attribution: attribution || DEFAULT_ATTRIBUTION
	};
}

/** Server-Administration: Kartendienste speichern (leer: OpenStreetMap) */
export async function saveMapConfig(form: FormData) {
	const text = (name: string) => {
		const v = form.get(name);
		return typeof v === 'string' ? v.trim() : '';
	};
	const tiles = text('tiles');
	const geocoder = text('geocoder').replace(/\/+$/, '');
	const attribution = text('attribution').slice(0, 200);
	if (tiles) {
		const problem = tileTemplateProblem(tiles);
		if (problem) throw new FormError(`Kartenbilder: ${problem}`, 'tiles');
	}
	if (geocoder) {
		const problem = geocoderProblem(geocoder);
		if (problem) throw new FormError(`Ortssuche: ${problem}`, 'geocoder');
	}
	await Promise.all([
		setSetting('maps.tiles', tiles),
		setSetting('maps.geocoder', geocoder),
		setSetting('maps.attribution', attribution)
	]);
	tileCache.clear();
}

// ── Ortssuche ────────────────────────────────────────────────────────────────

let queue: Promise<unknown> = Promise.resolve();
let lastRequest = 0;

/** Nacheinander, mindestens 1,1 s Abstand (Nominatim: höchstens eine Anfrage pro Sekunde) */
function throttled<T>(task: () => Promise<T>): Promise<T> {
	const run = queue.then(async () => {
		const wait = lastRequest + 1100 - Date.now();
		if (wait > 0) await new Promise((r) => setTimeout(r, wait));
		lastRequest = Date.now();
		return task();
	});
	queue = run.catch(() => undefined);
	return run;
}

/** Einen Ort suchen; null heißt „nicht gefunden“, ein Fehler heißt „später nochmal“ */
async function search(
	geocoder: string,
	text: string,
	area: LatLon | null,
	extra: Record<string, string> = {}
): Promise<unknown> {
	const url = new URL(`${geocoder}/search`);
	url.searchParams.set('q', text);
	url.searchParams.set('format', 'jsonv2');
	url.searchParams.set('limit', '1');
	url.searchParams.set('accept-language', 'de');
	const box = viewbox(area);
	if (box) url.searchParams.set('viewbox', box);
	for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
	const res = await fetch(url, {
		headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
		signal: AbortSignal.timeout(10_000)
	});
	if (!res.ok) throw new Error(`Ortssuche: HTTP ${res.status}`);
	return res.json();
}

async function lookup(
	geocoder: string,
	text: string,
	area: LatLon | null
): Promise<(LatLon & { label: string }) | null> {
	return readGeocode(await search(geocoder, text, area));
}

/** Adresse des Haushalts suchen (bis zu fünf Treffer zum Auswählen) */
export async function searchHomeAddress(
	family: Pick<Family, 'latitude' | 'longitude' | 'homeLatitude' | 'homeLongitude'>,
	query: string
): Promise<AddressHit[]> {
	const { geocoder } = await mapConfig();
	const body = await throttled(() =>
		search(geocoder, query, areaOf(family), { limit: '5', addressdetails: '1' })
	);
	return readAddresses(body);
}

/**
 * Adresse des Haushalts speichern. Fehlt noch der Wetter-Ort, gilt der Ort der Adresse.
 * Automatisch gefundene Orte werden danach neu gesucht – jetzt rund um die richtige Adresse.
 */
export async function setHome(
	family: Pick<Family, 'id' | 'latitude'>,
	home: { address: string; lat: number; lon: number; city: string | null }
) {
	const { address, lat, lon, city } = home;
	if (!address.trim() || address.length > 200) throw new FormError('Bitte eine Adresse wählen.');
	if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
		throw new FormError('Ungültige Adresse.');
	}
	await db.transaction(async (tx) => {
		await tx
			.update(families)
			.set({
				homeAddress: address.trim(),
				homeLatitude: lat,
				homeLongitude: lon,
				...(family.latitude == null
					? { locationName: city ?? address.trim(), latitude: lat, longitude: lon }
					: {})
			})
			.where(eq(families.id, family.id));
		await tx
			.delete(placeGeocodes)
			.where(and(eq(placeGeocodes.familyId, family.id), eq(placeGeocodes.manual, false)));
	});
	publish(family.id, 'family');
	publish(family.id, 'calendar');
}

/** Adresse des Haushalts entfernen: dann gibt es keine Entfernungen mehr */
export async function clearHome(familyId: string) {
	await db
		.update(families)
		.set({ homeAddress: null, homeLatitude: null, homeLongitude: null })
		.where(eq(families.id, familyId));
	publish(familyId, 'family');
	publish(familyId, 'calendar');
}

const pending = new Set<string>();

/** Sucht FamHub gerade Orte dieser Familie? Dann schauen die Seiten gleich noch einmal nach. */
export function searching(familyId: string): boolean {
	for (const key of pending) if (key.startsWith(`${familyId}|`)) return true;
	return false;
}

/** Fehlende Orte im Hintergrund suchen; danach aktualisieren sich offene Seiten */
type Located = Pick<Family, 'latitude' | 'longitude' | 'homeLatitude' | 'homeLongitude'>;

function searchLater(family: Pick<Family, 'id'> & Located, keys: string[]) {
	const todo = keys.filter((k) => !pending.has(`${family.id}|${k}`));
	if (!todo.length) return;
	for (const k of todo) pending.add(`${family.id}|${k}`);
	const area = areaOf(family);
	void (async () => {
		let changed = false;
		const { geocoder } = await mapConfig();
		for (const key of todo) {
			try {
				const hit = await throttled(() => lookup(geocoder, key, area));
				await db
					.insert(placeGeocodes)
					.values({
						familyId: family.id,
						query: key,
						found: !!hit,
						latitude: hit?.lat ?? null,
						longitude: hit?.lon ?? null,
						label: hit?.label ?? null,
						checkedAt: new Date()
					})
					.onConflictDoUpdate({
						target: [placeGeocodes.familyId, placeGeocodes.query],
						set: {
							found: !!hit,
							latitude: hit?.lat ?? null,
							longitude: hit?.lon ?? null,
							label: hit?.label ?? null,
							checkedAt: new Date()
						},
						// Von Hand gesetzte Orte bleiben
						setWhere: eq(placeGeocodes.manual, false)
					});
				changed = true;
			} catch (e) {
				console.warn('Karte: Ort nicht gesucht –', e instanceof Error ? e.message : e);
			} finally {
				pending.delete(`${family.id}|${key}`);
			}
		}
		if (changed) publish(family.id, 'calendar');
	})();
}

/**
 * Das Zuhause für Entfernungen und Routen: nur die eingetragene Adresse. Der Wetter-Ort ist nur
 * die Ortsmitte – Entfernungen von dort wären irreführend.
 */
export function homeOf(family: Pick<Family, 'homeLatitude' | 'homeLongitude'>): LatLon | null {
	return family.homeLatitude != null && family.homeLongitude != null
		? { lat: family.homeLatitude, lon: family.homeLongitude }
		: null;
}

/** Wo die Familie ungefähr wohnt: Adresse, sonst Wetter-Ort. Für die Ortssuche und Plausibilität. */
export function areaOf(family: Located): LatLon | null {
	return (
		homeOf(family) ??
		(family.latitude != null && family.longitude != null
			? { lat: family.latitude, lon: family.longitude }
			: null)
	);
}

export type PlaceInfo = Place & {
	/** Luftlinie von der Haushaltsadresse; null ohne Adresse */
	km: number | null;
	/** Weit weg vom Wohnort gefunden – vielleicht ein Namensvetter */
	far: boolean;
};

/**
 * Gefundene Orte zu Terminen (Termin-ID → Ort). Liefert nur Gespeichertes und stößt die Suche nach
 * dem Rest an. Mit ausgeschalteter Karte: nichts.
 */
export async function placesFor(
	family: Pick<Family, 'id' | 'mapsEnabled'> & Located,
	items: { id: string; location?: string | null }[]
): Promise<Record<string, PlaceInfo>> {
	if (!family.mapsEnabled) return {};
	const keyOf = new Map<string, string>();
	for (const item of items) {
		const key = placeKey(item.location);
		if (key) keyOf.set(item.id, key);
	}
	const keys = [...new Set(keyOf.values())];
	if (!keys.length) return {};
	const rows = await db
		.select()
		.from(placeGeocodes)
		.where(and(eq(placeGeocodes.familyId, family.id), inArray(placeGeocodes.query, keys)));
	const byKey = new Map(rows.map((r) => [r.query, r]));
	const stale = Date.now() - RETRY_DAYS * 86_400_000;
	searchLater(
		family,
		keys.filter((k) => {
			const row = byKey.get(k);
			return !row || (!row.found && !row.manual && row.checkedAt.getTime() < stale);
		})
	);
	const home = homeOf(family);
	const area = areaOf(family);
	const out: Record<string, PlaceInfo> = {};
	for (const [id, key] of keyOf) {
		const row = byKey.get(key);
		if (!row?.found || row.latitude == null || row.longitude == null) continue;
		const place = { lat: row.latitude, lon: row.longitude };
		out[id] = {
			...place,
			label: row.label,
			manual: row.manual,
			km: home ? distanceKm(home, place) : null,
			far: looksFar(area, place, row.manual)
		};
	}
	return out;
}

/** Den Ort eines Termins von Hand auf der Karte festlegen */
export async function setPlace(familyId: string, location: string, lat: number, lon: number) {
	const key = placeKey(location);
	if (!key) throw new FormError('Dieser Termin hat keinen Ort.');
	if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
		throw new FormError('Ungültige Stelle auf der Karte.');
	}
	const values = {
		found: true,
		latitude: lat,
		longitude: lon,
		manual: true,
		checkedAt: new Date()
	};
	await db
		.insert(placeGeocodes)
		.values({ familyId, query: key, label: null, ...values })
		.onConflictDoUpdate({ target: [placeGeocodes.familyId, placeGeocodes.query], set: values });
	publish(familyId, 'calendar');
}

/** Von Hand gesetzten Ort vergessen: wird neu gesucht */
export async function resetPlace(family: Pick<Family, 'id'>, location: string) {
	const key = placeKey(location);
	if (!key) return;
	await db
		.delete(placeGeocodes)
		.where(and(eq(placeGeocodes.familyId, family.id), eq(placeGeocodes.query, key)));
	publish(family.id, 'calendar');
}

// ── Kartenbilder ─────────────────────────────────────────────────────────────

const TILE_TTL = 7 * 86_400_000;
const TILE_CACHE_SIZE = 3000;
const tileCache = new Map<string, { body: Uint8Array; type: string; at: number }>();

/** Ein Kartenbild über den Server (mit Zwischenspeicher, älteste fliegen zuerst raus) */
export async function getTile(z: number, x: number, y: number) {
	const key = `${z}/${x}/${y}`;
	const hit = tileCache.get(key);
	if (hit && Date.now() - hit.at < TILE_TTL) {
		tileCache.delete(key);
		tileCache.set(key, hit);
		return hit;
	}
	const { tiles } = await mapConfig();
	const res = await fetch(tileUrl(tiles, z, x, y), {
		headers: { 'User-Agent': USER_AGENT, Accept: 'image/png,image/*' },
		signal: AbortSignal.timeout(10_000)
	});
	const type = res.headers.get('content-type') ?? '';
	if (!res.ok || !type.startsWith('image/')) {
		if (hit) return hit;
		throw new Error(`Kartenbild: HTTP ${res.status}`);
	}
	const body = new Uint8Array(await res.arrayBuffer());
	const entry = { body, type, at: Date.now() };
	tileCache.set(key, entry);
	while (tileCache.size > TILE_CACHE_SIZE) {
		const oldest = tileCache.keys().next().value;
		if (oldest === undefined) break;
		tileCache.delete(oldest);
	}
	return entry;
}

// ── Übersicht: wohin geht es in den nächsten Tagen? ─────────────────────────

export type Stop = {
	key: string;
	id: string;
	title: string;
	when: string;
	day: string;
	location: string;
	color: string;
	place: PlaceInfo | null;
};

/** Termine mit Ort in den nächsten `days` Tagen (ab heute), mit gefundenem Ort, nach Zeit */
export async function upcomingStops(
	family: Family,
	viewer: Viewer,
	days = 14,
	now = new Date()
): Promise<Stop[]> {
	if (!family.mapsEnabled) return [];
	const today = todayFor(family);
	const list = await eventsForDays(family, today, days, viewer);
	const withPlace = list.filter(
		(e) => placeKey(e.location) && (e.allDay || e.endAt.getTime() > now.getTime())
	);
	const places = await placesFor(family, withPlace);
	return withPlace
		.sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
		.map((e) => {
			const day = e.allDay && e.startDate ? e.startDate : localDate(e.startAt, family.timezone);
			return {
				key: `${e.id}-${e.startAt.getTime()}`,
				id: e.id,
				title: e.title,
				day,
				when: whenLabel(day, today, e.allDay ? null : localTime(e.startAt, family.timezone)),
				location: e.location ?? '',
				color: e.calendarColor,
				place: places[e.id] ?? null
			};
		});
}
