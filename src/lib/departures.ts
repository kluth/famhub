/**
 * Abfahrtsmonitor: Antworten der Fahrplan-API (MOTIS/Transitous) lesen, nach Linien und
 * Richtung filtern und ausrechnen, wann man losgehen muss. Reine Logik ohne Netz.
 */
import { fold } from '#lib/voice/text.js';

export type Departure = {
	line: string;
	headsign: string;
	mode: string;
	/** Geplante und erwartete Abfahrt (ISO) */
	planned: string;
	expected: string;
	realtime: boolean;
	cancelled: boolean;
	track: string | null;
	color: string | null;
};

export type StopMatch = { id: string; name: string; area: string | null; modes: string[] };

export type StopFilter = { lines: string[]; direction: string | null };

export const MAX_STOPS = 6;
export const MAX_LINES = 12;
export const STOP_LABEL_MAX = 30;
export const MAX_WALK_MINUTES = 60;

const MODE_ICONS: Record<string, string> = {
	BUS: '🚌',
	COACH: '🚌',
	TRAM: '🚋',
	SUBWAY: '🚇',
	SUBURBAN: '🚆',
	REGIONAL_RAIL: '🚆',
	REGIONAL_FAST_RAIL: '🚆',
	RAIL: '🚆',
	LONG_DISTANCE: '🚄',
	HIGHSPEED_RAIL: '🚄',
	NIGHT_RAIL: '🚆',
	FERRY: '⛴️',
	AERIAL_LIFT: '🚡',
	FUNICULAR: '🚞',
	ODM: '🚐'
};

export function modeIcon(mode: string): string {
	return MODE_ICONS[mode] ?? '🚏';
}

function isRecord(v: unknown): v is Record<string, unknown> {
	return !!v && typeof v === 'object' && !Array.isArray(v);
}

function str(v: unknown): string | null {
	return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** „RE7 (11292)“ → „RE7“, „ICE 871“ bleibt; sonst die Kurzbezeichnung der Linie */
export function lineLabel(displayName: string | null, routeShortName: string | null): string {
	const shown = displayName?.replace(/\s*\(\d+\)\s*$/, '').trim();
	return (shown || routeShortName || '?').slice(0, 16);
}

/** Antwort von `/api/v6/stoptimes` in Abfahrten umwandeln (Unbrauchbares fällt weg) */
export function parseStopTimes(body: unknown): Departure[] {
	const list = isRecord(body) && Array.isArray(body.stopTimes) ? body.stopTimes : [];
	const out: Departure[] = [];
	for (const s of list) {
		if (!isRecord(s) || !isRecord(s.place)) continue;
		const p = s.place;
		const expected = str(p.departure) ?? str(p.scheduledDeparture);
		const planned = str(p.scheduledDeparture) ?? expected;
		if (!expected || !planned || Number.isNaN(Date.parse(expected))) continue;
		const color = str(s.routeColor);
		out.push({
			line: lineLabel(str(s.displayName), str(s.routeShortName)),
			headsign: (str(s.headsign) ?? str(s.tripTo) ?? '').slice(0, 60),
			mode: str(s.mode) ?? 'BUS',
			planned,
			expected,
			realtime: s.realTime === true,
			cancelled: s.cancelled === true || s.tripCancelled === true || p.cancelled === true,
			track: str(p.track) ?? str(p.scheduledTrack),
			color: color && /^[0-9a-f]{6}$/i.test(color) ? `#${color.toLowerCase()}` : null
		});
	}
	return out.sort((a, b) => Date.parse(a.expected) - Date.parse(b.expected));
}

/** Antwort von `/api/v1/geocode` (nur Haltestellen) */
export function parseStopMatches(body: unknown): StopMatch[] {
	const list = Array.isArray(body) ? body : [];
	return list
		.filter(
			(m): m is Record<string, unknown> =>
				isRecord(m) && m.type === 'STOP' && !!str(m.id) && !!str(m.name)
		)
		.slice(0, 10)
		.map((m) => {
			const areas = Array.isArray(m.areas) ? m.areas.filter(isRecord) : [];
			const area = str(areas.find((a) => a.default === true)?.name) ?? str(areas.at(-1)?.name);
			return {
				id: String(m.id).slice(0, 200),
				name: String(m.name).slice(0, 120),
				area: area && area !== m.name ? area : null,
				modes: (Array.isArray(m.modes) ? m.modes : []).filter(
					(x): x is string => typeof x === 'string'
				)
			};
		});
}

/** Linien aus einer Eingabe wie „42, 7 S1“ */
export function parseLines(input: string): string[] {
	return [
		...new Set(
			input
				.split(/[,;\s]+/)
				.map((l) => l.trim())
				.filter((l) => /^[\p{L}\p{N}-]{1,12}$/u.test(l))
		)
	].slice(0, MAX_LINES);
}

function lineMatches(line: string, wanted: string): boolean {
	const b = fold(wanted);
	if (fold(line) === b) return true;
	// „Bus 42“ passt zu „42“, „S1“ nicht zu „1“
	const parts = line.split(/\s+/).map(fold);
	return parts.length > 1 && parts.at(-1) === b;
}

export function filterDepartures(list: Departure[], filter: StopFilter): Departure[] {
	const dir = filter.direction ? fold(filter.direction) : null;
	return list.filter(
		(d) =>
			(!filter.lines.length || filter.lines.some((l) => lineMatches(d.line, l))) &&
			(!dir || fold(d.headsign).includes(dir))
	);
}

/** Verspätung in Minuten (gerundet, nie negativ angezeigt unter einer Minute) */
export function delayMinutes(d: Departure): number {
	return Math.round((Date.parse(d.expected) - Date.parse(d.planned)) / 60_000);
}

/** Minuten bis zur Abfahrt */
export function minutesUntil(d: Departure, now: Date): number {
	return Math.floor((Date.parse(d.expected) - now.getTime()) / 60_000);
}

/** Minuten, bis man mit Fußweg losgehen muss (negativ: nicht mehr zu schaffen) */
export function leaveIn(d: Departure, walkMinutes: number, now: Date): number {
	return minutesUntil(d, now) - walkMinutes;
}

/** Die nächsten erreichbaren Abfahrten (Ausfälle bleiben sichtbar, zählen aber nicht) */
export function upcoming(list: Departure[], walkMinutes: number, now: Date, n = 4): Departure[] {
	return list
		.filter((d) => leaveIn(d, walkMinutes, now) >= 0 || (d.cancelled && minutesUntil(d, now) >= 0))
		.slice(0, n);
}

/** „jetzt“, „in 1 Min.“, „in 12 Min.“ – ab einer Stunde die Uhrzeit */
export function departureIn(minutes: number, clock: string): string {
	if (minutes <= 0) return 'jetzt';
	if (minutes >= 60) return clock;
	return `in ${minutes} Min.`;
}

/** Ist jetzt (HH:MM) im Zeitfenster der Startseite? */
export function inShowWindow(now: string, from: string, until: string): boolean {
	return from <= until ? now >= from && now < until : now >= from || now < until;
}

/* ---------- Pendel-Hinweis (P8): meine Verbindung fällt aus oder ist spät ---------- */

const clockOf = (iso: string, timeZone: string) =>
	new Intl.DateTimeFormat('de-DE', { timeZone, hour: '2-digit', minute: '2-digit' }).format(
		new Date(iso)
	);
const minutesOf = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
/** „07:42“ → „7:42 Uhr“ */
const spoken = (hm: string) => `${Number(hm.slice(0, 2))}:${hm.slice(3, 5)} Uhr`;

/** Ab so vielen Minuten Verspätung gibt es eine Mitteilung */
export const COMMUTE_LATE_MINUTES = 5;
/** So lange vor der Abfahrt wird geschaut */
export const COMMUTE_WATCH_MINUTES = 60;

/** Die beobachtete Abfahrt: geplante Uhrzeit höchstens 2 Minuten neben der eingestellten */
export function watchedDeparture(
	list: Departure[],
	watchTime: string,
	timeZone: string
): Departure | null {
	const want = minutesOf(watchTime);
	let best: Departure | null = null;
	let gap = 3;
	for (const d of list) {
		const diff = Math.abs(minutesOf(clockOf(d.planned, timeZone)) - want);
		if (diff < gap) {
			best = d;
			gap = diff;
		}
	}
	return best;
}

/** Wird gerade geschaut? Mo–Fr in der Stunde vor der Abfahrt */
export function commuteWindow(watchTime: string, nowClock: string, weekday: number): boolean {
	if (weekday === 0 || weekday === 6) return false;
	const until = minutesOf(watchTime);
	const now = minutesOf(nowClock);
	return now >= until - COMMUTE_WATCH_MINUTES && now <= until;
}

export type CommuteProblem = 'cancelled' | 'late';

export function commuteProblem(d: Departure): CommuteProblem | null {
	if (d.cancelled) return 'cancelled';
	return delayMinutes(d) >= COMMUTE_LATE_MINUTES ? 'late' : null;
}

/**
 * Text der Mitteilung. `school`: erste Stunde je Kind (HH:MM) – mit Fahrzeit wird geprüft, ob es
 * noch reicht.
 */
export function commuteNotice(input: {
	stop: string;
	watched: Departure;
	problem: CommuteProblem;
	/** Spätere Abfahrten derselben Haltestelle (gefiltert) */
	later: Departure[];
	timeZone: string;
	rideMinutes?: number | null;
	school?: { name: string; start: string }[];
}): { title: string; body: string } {
	const { watched, timeZone } = input;
	const planned = clockOf(watched.planned, timeZone);
	const line = `${watched.line} um ${spoken(planned)}`;
	// Womit kommt man stattdessen an?
	const next =
		input.problem === 'cancelled'
			? (input.later.find(
					(d) => !d.cancelled && Date.parse(d.expected) > Date.parse(watched.planned)
				) ?? null)
			: watched;
	const nextClock = next ? clockOf(next.expected, timeZone) : null;
	const parts: string[] = [];
	if (input.problem === 'cancelled') {
		parts.push(
			nextClock && next
				? `${line} fällt aus. Nächste: ${next.line} um ${spoken(nextClock)}.`
				: `${line} fällt aus.`
		);
	} else {
		parts.push(`${line} kommt ${delayMinutes(watched)} Min. später (${spoken(nextClock!)}).`);
	}
	if (next && input.rideMinutes) {
		const arrive = minutesOf(nextClock!) + input.rideMinutes;
		for (const kid of input.school ?? []) {
			if (arrive > minutesOf(kid.start)) {
				const hm = `${String(Math.floor(arrive / 60) % 24).padStart(2, '0')}:${String(arrive % 60).padStart(2, '0')}`;
				parts.push(
					`${kid.name} wäre erst um ${spoken(hm)} an der Schule – Unterricht ab ${spoken(kid.start)}.`
				);
			}
		}
	}
	return {
		title: `${input.problem === 'cancelled' ? '🚫' : '⏱️'} ${input.stop}: ${
			input.problem === 'cancelled' ? 'Verbindung fällt aus' : 'Verbindung verspätet'
		}`,
		body: parts.join(' ')
	};
}
