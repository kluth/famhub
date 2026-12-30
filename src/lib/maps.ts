/** Karten für Termine mit Ort: reine Hilfsfunktionen (ohne Datenbank, ohne Netz) */

export type LatLon = { lat: number; lon: number };

/** Gefundener Ort eines Termins */
export type Place = LatLon & { label: string | null; manual: boolean };

/** Ein Punkt auf der Karte */
export type MapPoint = LatLon & {
	id: string;
	title: string;
	/** Kleine Zeile unter dem Titel, z. B. „Mo 14:30“ */
	when?: string;
	color?: string;
	href?: string;
};

export const DEFAULT_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const DEFAULT_GEOCODER = 'https://nominatim.openstreetmap.org';
export const DEFAULT_ATTRIBUTION = '© OpenStreetMap-Mitwirkende';

/** Größte Zoomstufe, die der Kachel-Server ausliefern muss */
export const MAX_ZOOM = 19;

const ONLINE =
	/(^|\s)(https?:\/\/|www\.)|\b(zoom|teams|meet|webex|jitsi|skype|discord|online|videocall|video-?konferenz|telefon(isch)?|anruf)\b/i;

/** Ortstext ohne echten Ort (Videokonferenz, Telefon, leer)? */
export function isOnline(location: string): boolean {
	return ONLINE.test(location);
}

/** Schlüssel für den Zwischenspeicher: gleiche Orte, gleicher Schlüssel */
export function placeKey(location: string | null | undefined): string | null {
	if (!location) return null;
	const key = location
		.replace(/\s+/g, ' ')
		.replace(/\s*,\s*/g, ', ')
		.trim()
		.toLowerCase()
		.slice(0, 200);
	if (key.length < 3 || isOnline(key)) return null;
	return key;
}

const RAD = Math.PI / 180;

/** Luftlinie in Kilometern (Haversine) */
export function distanceKm(a: LatLon, b: LatLon): number {
	const dLat = (b.lat - a.lat) * RAD;
	const dLon = (b.lon - a.lon) * RAD;
	const h =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** „ca. 800 m“, „ca. 4,2 km“, „ca. 37 km“ (Luftlinie) */
export function distanceLabel(km: number): string {
	if (km < 0.05) return 'gleich nebenan';
	if (km < 1) return `ca. ${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
	if (km < 10) return `ca. ${km.toFixed(1).replace('.', ',')} km`;
	return `ca. ${Math.round(km)} km`;
}

/** Gesprochen: „etwa 4 Kilometer“ */
export function distanceSpoken(km: number): string {
	if (km < 1) return `etwa ${Math.max(50, Math.round((km * 1000) / 50) * 50)} Meter`;
	const n = km < 10 ? Math.round(km * 2) / 2 : Math.round(km);
	const text = String(n).replace('.', ',');
	return `etwa ${text} Kilometer`;
}

/** Route planen: OpenStreetMap im Browser, `geo:` öffnet die Karten-App am Handy */
export function routeLinks(to: LatLon, label: string, from?: LatLon | null) {
	const t = `${to.lat.toFixed(5)},${to.lon.toFixed(5)}`;
	const route = from
		? `https://www.openstreetmap.org/directions?from=${from.lat.toFixed(5)},${from.lon.toFixed(5)}&to=${t}`
		: `https://www.openstreetmap.org/directions?to=${t}`;
	return {
		route,
		show: `https://www.openstreetmap.org/?mlat=${to.lat.toFixed(5)}&mlon=${to.lon.toFixed(5)}#map=17/${t.replace(',', '/')}`,
		app: `geo:${t}?q=${t}(${encodeURIComponent(label.slice(0, 60))})`
	};
}

/**
 * Prüft eine Kachel-Adresse wie `https://tile.openstreetmap.org/{z}/{x}/{y}.png`.
 * Liefert eine Fehlermeldung oder null.
 */
export function tileTemplateProblem(template: string): string | null {
	let url: URL;
	try {
		url = new URL(template.replace(/\{[a-z]\}/g, '0'));
	} catch {
		return 'Das ist keine gültige Adresse.';
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') {
		return 'Die Adresse muss mit https:// beginnen.';
	}
	for (const part of ['{z}', '{x}', '{y}']) {
		if (!template.includes(part)) return `In der Adresse fehlt ${part}.`;
	}
	return null;
}

/** Konkrete Kachel-Adresse; `{s}` wird reihum a/b/c */
export function tileUrl(template: string, z: number, x: number, y: number): string {
	return template
		.replace('{s}', 'abc'[(x + y) % 3])
		.replace('{z}', String(z))
		.replace('{x}', String(x))
		.replace('{y}', String(y))
		.replace('{r}', '');
}

/** Gültige Kachel-Koordinaten? */
export function validTile(z: number, x: number, y: number): boolean {
	if (![z, x, y].every(Number.isInteger) || z < 0 || z > MAX_ZOOM) return false;
	const n = 2 ** z;
	return x >= 0 && y >= 0 && x < n && y < n;
}

/** Prüft eine Geocoder-Adresse (Nominatim-kompatibel). Liefert eine Fehlermeldung oder null. */
export function geocoderProblem(base: string): string | null {
	try {
		const url = new URL(base);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') {
			return 'Die Adresse muss mit https:// beginnen.';
		}
		return null;
	} catch {
		return 'Das ist keine gültige Adresse.';
	}
}

/** Antwort von Nominatim `/search?format=jsonv2` lesen (erster Treffer) */
export function readGeocode(body: unknown): (LatLon & { label: string }) | null {
	if (!Array.isArray(body) || body.length === 0) return null;
	const first: unknown = body[0];
	if (!first || typeof first !== 'object') return null;
	const hit = first as Record<string, unknown>;
	const lat = Number(hit.lat);
	const lon = Number(hit.lon);
	if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
		return null;
	}
	const name = typeof hit.display_name === 'string' ? hit.display_name : '';
	// „Hallenbad, Seedammweg, Kirdorf, Bad Homburg, Hochtaunuskreis, Hessen, 61352, Deutschland“
	// → die ersten drei Teile reichen
	const label = name
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean)
		.slice(0, 3)
		.join(', ');
	return { lat, lon, label };
}

/** Ab dieser Luftlinie vom Wohnort ist ein gefundener Ort verdächtig (Namensvetter woanders?) */
export const FAR_KM = 150;

/** Gefundener Ort weit weg vom Wohnort – und nicht von Hand gesetzt? */
export function looksFar(area: LatLon | null, place: LatLon, manual: boolean): boolean {
	return !manual && !!area && distanceKm(area, place) > FAR_KM;
}

/** Gefundene Adresse für das Zuhause */
export type AddressHit = LatLon & { label: string; city: string | null };

/**
 * Antwort der Adresssuche (Nominatim, `addressdetails=1`) lesen:
 * „Seedammweg 7, 61352 Bad Homburg“ statt der langen Kette mit Kreis und Bundesland.
 */
export function readAddresses(body: unknown, max = 5): AddressHit[] {
	if (!Array.isArray(body)) return [];
	const out: AddressHit[] = [];
	for (const item of body as unknown[]) {
		if (!item || typeof item !== 'object') continue;
		const hit = item as Record<string, unknown>;
		const lat = Number(hit.lat);
		const lon = Number(hit.lon);
		if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
			continue;
		const a =
			hit.address && typeof hit.address === 'object'
				? (hit.address as Record<string, unknown>)
				: {};
		const text = (k: string) => {
			const v = a[k];
			return typeof v === 'string' ? v : '';
		};
		const city = text('city') || text('town') || text('village') || text('municipality') || null;
		const street = [text('road') || text('pedestrian') || text('footway'), text('house_number')]
			.filter(Boolean)
			.join(' ');
		const place = [text('postcode'), city ?? ''].filter(Boolean).join(' ');
		const name = typeof hit.display_name === 'string' ? hit.display_name : '';
		const label =
			street && place
				? `${street}, ${place}`
				: name
						.split(',')
						.map((x) => x.trim())
						.filter(Boolean)
						.slice(0, 3)
						.join(', ');
		if (!label || out.some((o) => o.label === label)) continue;
		out.push({ lat, lon, label, city });
		if (out.length >= max) break;
	}
	return out;
}

/** Suchbereich um das Zuhause (Nominatim `viewbox`), etwa ±0,5° ≈ 50 km */
export function viewbox(home: LatLon | null): string | null {
	if (!home) return null;
	const d = 0.5;
	return [home.lon - d, home.lat + d, home.lon + d, home.lat - d]
		.map((n) => n.toFixed(4))
		.join(',');
}

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** „heute 14:30“, „morgen ganztägig“, „Fr 2.1. 9:00“ */
export function whenLabel(day: string, today: string, time: string | null): string {
	const diff = Math.round(
		(Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000
	);
	const d = new Date(`${day}T00:00:00Z`);
	const name =
		diff === 0
			? 'heute'
			: diff === 1
				? 'morgen'
				: `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}.${d.getUTCMonth() + 1}.`;
	return `${name} ${time ?? 'ganztägig'}`;
}
