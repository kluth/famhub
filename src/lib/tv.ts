/**
 * Urlaubsgerät und Fernseher: Kopplung auf Zeit, Steuerung ohne Touch, Kamera und Mikro –
 * mit den Tasten der Fernbedienung oder mit dem Handy als Fernbedienung.
 */

export const DEVICE_KINDS = [
	{ key: 'tablet', label: 'Tablet' },
	{ key: 'tv', label: 'Fernseher' }
] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number]['key'];

export function isDeviceKind(v: unknown): v is DeviceKind {
	return v === 'tablet' || v === 'tv';
}

/** Länger als ein langer Urlaub bleibt keine Kopplung auf Zeit */
export const MAX_STAY_DAYS = 120;

function dayNumber(day: string): number | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
	const [y, m, d] = day.split('-').map(Number);
	const t = Date.UTC(y, m - 1, d);
	const back = new Date(t);
	if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d)
		return null;
	return t / 86_400_000;
}

/**
 * Letzter Tag der Kopplung aus dem Formular prüfen: leer = dauerhaft, sonst heute bis
 * MAX_STAY_DAYS Tage voraus. Gibt eine Fehlermeldung oder den Tag zurück.
 */
export function checkUntil(
	day: string,
	today: string
): { ok: true; day: string | null } | { ok: false; error: string } {
	const value = day.trim();
	if (!value) return { ok: true, day: null };
	const n = dayNumber(value);
	const t = dayNumber(today);
	if (n === null || t === null) return { ok: false, error: 'Bitte ein gültiges Datum wählen.' };
	if (n < t) return { ok: false, error: 'Das Datum liegt schon in der Vergangenheit.' };
	if (n - t > MAX_STAY_DAYS)
		return {
			ok: false,
			error: `Höchstens ${MAX_STAY_DAYS} Tage – für länger das Gerät dauerhaft koppeln.`
		};
	return { ok: true, day: value };
}

/** Wie viele Tage bis zum Ablauf (0 = heute ist der letzte Tag) */
export function daysLeft(lastDay: string, today: string): number {
	const n = dayNumber(lastDay);
	const t = dayNumber(today);
	if (n === null || t === null) return 0;
	return Math.max(0, n - t);
}

export function untilLabel(lastDay: string, today: string): string {
	const left = daysLeft(lastDay, today);
	const [y, m, d] = lastDay.split('-').map(Number);
	const date = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('de-DE', {
		weekday: 'short',
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	});
	if (left === 0) return `heute (${date})`;
	if (left === 1) return `morgen (${date})`;
	return `${date} – noch ${left} Tage`;
}

// ---------------------------------------------------------------------------
// Tasten der Fernbedienung
// ---------------------------------------------------------------------------

export type RemoteKey = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'home';
export const REMOTE_KEYS: RemoteKey[] = ['up', 'down', 'left', 'right', 'ok', 'back', 'home'];

/** Bereiche, die das Handy und die Farbtasten direkt öffnen */
export const REMOTE_AREAS = [
	{ key: 'home', label: 'Start', path: '/kiosk' },
	{ key: 'calendar', label: 'Termine', path: '/kiosk/calendar' },
	{ key: 'chores', label: 'Aufgaben', path: '/kiosk/chores' },
	{ key: 'shopping', label: 'Einkauf', path: '/kiosk/shopping' },
	{ key: 'meals', label: 'Essen', path: '/kiosk/meals' },
	{ key: 'family', label: 'Familie', path: '/kiosk/family' },
	{ key: 'karte', label: 'Karte', path: '/kiosk/karte' },
	{ key: 'unterwegs', label: 'Unterwegs', path: '/kiosk/unterwegs' },
	{ key: 'rewards', label: 'Belohnungen', path: '/kiosk/rewards' },
	{ key: 'health', label: 'Gesundheit', path: '/kiosk/health' }
] as const;
export type RemoteArea = (typeof REMOTE_AREAS)[number]['key'];

export function areaPath(key: string): string | null {
	return REMOTE_AREAS.find((a) => a.key === key)?.path ?? null;
}

/** Farbtasten (rot, grün, gelb, blau) wie auf jeder TV-Fernbedienung */
const COLOR_AREAS: Record<string, RemoteArea> = {
	ColorF0Red: 'home',
	ColorF1Green: 'calendar',
	ColorF2Yellow: 'chores',
	ColorF3Blue: 'shopping'
};
const COLOR_CODES: Record<number, string> = {
	403: 'ColorF0Red',
	404: 'ColorF1Green',
	405: 'ColorF2Yellow',
	406: 'ColorF3Blue'
};

/** Was eine Taste am Fernseher bedeutet (Samsung Tizen, LG webOS, Android TV, Tastatur) */
export function keyAction(
	key: string,
	keyCode = 0
): { key: RemoteKey } | { area: RemoteArea } | { digit: number } | null {
	switch (key) {
		case 'ArrowUp':
			return { key: 'up' };
		case 'ArrowDown':
			return { key: 'down' };
		case 'ArrowLeft':
			return { key: 'left' };
		case 'ArrowRight':
			return { key: 'right' };
		case 'Escape':
		case 'GoBack':
		case 'BrowserBack':
		case 'Backspace':
			return { key: 'back' };
		case 'BrowserHome':
		case 'Home':
			return { key: 'home' };
	}
	// Tizen: 10009 = Zurück, webOS: 461 = Zurück
	if (keyCode === 10009 || keyCode === 461) return { key: 'back' };
	const color = COLOR_AREAS[key] ?? COLOR_AREAS[COLOR_CODES[keyCode] ?? ''];
	if (color) return { area: color };
	if (/^[1-9]$/.test(key)) return { digit: Number(key) };
	return null;
}

// ---------------------------------------------------------------------------
// Räumliche Navigation: das nächste Bedienelement in Pfeilrichtung
// ---------------------------------------------------------------------------

export type Box = { x: number; y: number; w: number; h: number };
export type Direction = 'up' | 'down' | 'left' | 'right';

/**
 * Index des Kandidaten, zu dem die Pfeiltaste springt – oder -1. Bevorzugt wird, was in
 * Richtung liegt und sich in der Querachse überschneidet; dann der kürzeste Weg.
 */
export function nextInDirection(from: Box, candidates: Box[], dir: Direction): number {
	const cx = from.x + from.w / 2;
	const cy = from.y + from.h / 2;
	let best = -1;
	let bestScore = Infinity;
	candidates.forEach((c, i) => {
		const ox = c.x + c.w / 2;
		const oy = c.y + c.h / 2;
		let main: number;
		let cross: number;
		let overlap: boolean;
		if (dir === 'down' || dir === 'up') {
			main = dir === 'down' ? c.y - (from.y + from.h) : from.y - (c.y + c.h);
			// Leicht überlappende Zeilen (Abstände < 0) zählen noch als „darunter“
			if ((dir === 'down' ? oy <= cy : oy >= cy) || main < -from.h / 2) return;
			cross = Math.abs(ox - cx);
			overlap = c.x < from.x + from.w && c.x + c.w > from.x;
		} else {
			main = dir === 'right' ? c.x - (from.x + from.w) : from.x - (c.x + c.w);
			if ((dir === 'right' ? ox <= cx : ox >= cx) || main < -from.w / 2) return;
			cross = Math.abs(oy - cy);
			overlap = c.y < from.y + from.h && c.y + c.h > from.y;
		}
		const score = Math.max(0, main) + cross * (overlap ? 0.3 : 2) + (overlap ? 0 : 400);
		if (score < bestScore) {
			bestScore = score;
			best = i;
		}
	});
	return best;
}

// ---------------------------------------------------------------------------
// Befehle vom Handy
// ---------------------------------------------------------------------------

export const REMOTE_TEXT_MAX = 300;

export type RemoteCommand =
	| { kind: 'key'; key: RemoteKey }
	| { kind: 'go'; area: RemoteArea }
	| { kind: 'say'; text: string };

/** Knopf „key:up“, „go:calendar“ oder Text zum Sprechen → Befehl (oder null) */
export function parseRemote(button: string, text = ''): RemoteCommand | null {
	const [kind, value] = button.split(':');
	if (kind === 'key' && (REMOTE_KEYS as string[]).includes(value))
		return { kind: 'key', key: value as RemoteKey };
	if (kind === 'go' && areaPath(value)) return { kind: 'go', area: value as RemoteArea };
	if (kind === 'say') {
		const t = text.trim().replace(/\s+/g, ' ').slice(0, REMOTE_TEXT_MAX);
		return t ? { kind: 'say', text: t } : null;
	}
	return null;
}
