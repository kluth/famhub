/**
 * Kalender-Abos (P16): Termine mit Uhrzeit aus iCal/ICS-Adressen (Outlook, Schichtplan-Apps,
 * Schule). Liest DTSTART/DTEND/DURATION mit TZID, UTC oder ohne Zone, einfache Wiederholungen
 * (RRULE mit FREQ/INTERVAL/COUNT/UNTIL/BYDAY), EXDATE, verschobene Einzeltermine und abgesagte
 * Termine. Reine Logik ohne Netz und Datenbank.
 */
import { addDays, dayNumber } from '#lib/chores/schedule.js';
import { localDate, localTime, zonedToUtc } from '#lib/time.js';

export const FEED_MODES = ['full', 'busy'] as const;
export type FeedMode = (typeof FEED_MODES)[number];
export const FEED_MODE_LABELS: Record<FeedMode, string> = {
	full: 'Alle Details',
	busy: 'Nur „belegt“ (ohne Titel und Ort)'
};
export const BUSY_TITLE = 'Belegt';
export const MAX_FEED_EVENTS = 3000;
/** So weit voraus werden Abos eingelesen */
export const FEED_HORIZON_DAYS = 180;
const MAX_PER_SERIES = 400;
const MAX_LINES = 200_000;

export function isFeedMode(value: unknown): value is FeedMode {
	return value === 'full' || value === 'busy';
}

export type FeedEvent = {
	/** Eindeutig je Vorkommen: UID plus Beginn */
	key: string;
	title: string;
	location: string | null;
	allDay: boolean;
	/** Ganztägig: lokale Daten, Ende exklusiv */
	startDate: string | null;
	endDate: string | null;
	startAt: Date;
	endAt: Date;
	recurring: boolean;
};

type Prop = { name: string; params: Record<string, string>; value: string };

/** Outlook schreibt Windows-Zonennamen; die häufigsten auf IANA abbilden */
const WINDOWS_ZONES: Record<string, string> = {
	'W. Europe Standard Time': 'Europe/Berlin',
	'Central Europe Standard Time': 'Europe/Budapest',
	'Romance Standard Time': 'Europe/Paris',
	'Central European Standard Time': 'Europe/Warsaw',
	'GMT Standard Time': 'Europe/London',
	UTC: 'UTC',
	'Coordinated Universal Time': 'UTC'
};

function validZone(zone: string | undefined, fallback: string): string {
	if (!zone) return fallback;
	const name = WINDOWS_ZONES[zone] ?? zone.replace(/^\/[^/]*\/[^/]*\//, '');
	try {
		new Intl.DateTimeFormat('de-DE', { timeZone: name });
		return name;
	} catch {
		return fallback;
	}
}

function unfold(text: string): string[] {
	return text
		.replace(/\r\n|\r/g, '\n')
		.replace(/\n[ \t]/g, '')
		.split('\n')
		.slice(0, MAX_LINES);
}

function parseLine(line: string): Prop | null {
	let inQuote = false;
	let colon = -1;
	for (let i = 0; i < line.length; i++) {
		const c = line[i];
		if (c === '"') inQuote = !inQuote;
		else if (c === ':' && !inQuote) {
			colon = i;
			break;
		}
	}
	if (colon < 0) return null;
	const [name, ...rawParams] = line.slice(0, colon).split(';');
	const params: Record<string, string> = {};
	for (const p of rawParams) {
		const eq = p.indexOf('=');
		if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
	}
	return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

function unescapeText(value: string) {
	return value
		.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? ' ' : c))
		.replace(/\s+/g, ' ')
		.trim();
}

/** Ein Zeitpunkt aus DTSTART/DTEND: ganztägig (Datum) oder Wanduhrzeit in einer Zone */
type Stamp = { date: string; time: string | null; zone: string };

function toStamp(prop: Prop, timeZone: string): Stamp | null {
	const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(prop.value.trim());
	if (!m) return null;
	const [, y, mo, d, h, mi, , z] = m;
	const date = `${y}-${mo}-${d}`;
	if (h === undefined || prop.params.VALUE === 'DATE') return { date, time: null, zone: timeZone };
	if (z) {
		const at = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi));
		return { date: localDate(at, timeZone), time: localTime(at, timeZone), zone: timeZone };
	}
	const zone = validZone(prop.params.TZID, timeZone);
	if (zone === timeZone) return { date, time: `${h}:${mi}`, zone };
	// In die Zone der Familie umrechnen, damit Wiederholungen dort richtig laufen
	const at = zonedToUtc(date, `${h}:${mi}`, zone);
	return { date: localDate(at, timeZone), time: localTime(at, timeZone), zone: timeZone };
}

/** „PT1H30M“, „P1D“, „P1W“ → Minuten */
export function durationMinutes(value: string): number | null {
	const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(
		value.trim()
	);
	if (!m || value.trim() === 'P' || /T$/.test(value.trim())) return null;
	const [, sign, w, d, h, mi] = m;
	const total = (+(w ?? 0) * 7 + +(d ?? 0)) * 1440 + +(h ?? 0) * 60 + +(mi ?? 0);
	return sign === '-' ? null : total;
}

const BYDAY: Record<string, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };

function isoWeekdayOf(date: string): number {
	const d = new Date(`${date}T12:00:00Z`).getUTCDay();
	return d === 0 ? 7 : d;
}

function addMonths(date: string, months: number): string | null {
	const [y, m, d] = date.split('-').map(Number);
	const total = y * 12 + (m - 1) + months;
	const year = Math.floor(total / 12);
	const month = (total % 12) + 1;
	const candidate = new Date(Date.UTC(year, month - 1, d));
	if (candidate.getUTCMonth() !== month - 1) return null;
	return `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Startdaten einer Serie zwischen `from` und `to` (inklusive) */
export function expandRule(start: string, rrule: string, from: string, to: string): string[] {
	const parts = Object.fromEntries(
		rrule.split(';').map((p) => {
			const [k, v = ''] = p.split('=');
			return [k.toUpperCase(), v.toUpperCase()];
		})
	);
	const freq = parts.FREQ;
	const interval = Math.max(1, Number(parts.INTERVAL) || 1);
	const count = parts.COUNT ? Number(parts.COUNT) : Infinity;
	const untilRaw = /^(\d{4})(\d{2})(\d{2})/.exec(parts.UNTIL ?? '');
	const until = untilRaw ? `${untilRaw[1]}-${untilRaw[2]}-${untilRaw[3]}` : null;
	const end = until && until < to ? until : to;
	const out: string[] = [];
	if (freq === 'WEEKLY') {
		const days = (parts.BYDAY ?? '')
			.split(',')
			.map((d) => BYDAY[d.replace(/^[+-]?\d+/, '')])
			.filter(Boolean)
			.sort();
		const weekdays = days.length ? days : [isoWeekdayOf(start)];
		// Montag der Startwoche; Wochen im Abstand `interval`
		const monday = addDays(start, 1 - isoWeekdayOf(start));
		// Mit COUNT muss von vorn gezählt werden, sonst direkt in den Zeitraum springen
		const skipWeeks =
			count === Infinity
				? Math.max(0, Math.floor((dayNumber(from) - dayNumber(monday)) / 7 / interval) - 1)
				: 0;
		let n = 0;
		for (let w = skipWeeks; w < skipWeeks + MAX_PER_SERIES * 2; w++) {
			const weekStart = addDays(monday, w * 7 * interval);
			if (weekStart > end) break;
			for (const wd of weekdays) {
				const date = addDays(weekStart, wd - 1);
				if (date < start) continue;
				if (date > end || n >= count) return out;
				n++;
				if (date >= from) out.push(date);
				if (out.length >= MAX_PER_SERIES) return out;
			}
		}
		return out;
	}
	const stepDays = freq === 'DAILY' ? interval : 0;
	const skipped =
		stepDays && count === Infinity
			? Math.max(0, Math.floor((dayNumber(from) - dayNumber(start)) / stepDays))
			: 0;
	for (let i = skipped, n = 0; n < count && i < skipped + MAX_PER_SERIES * 4; i++) {
		let date: string | null;
		if (freq === 'DAILY') date = addDays(start, i * interval);
		else if (freq === 'MONTHLY') date = addMonths(start, i * interval);
		else if (freq === 'YEARLY') date = addMonths(start, i * 12 * interval);
		else return start >= from && start <= to ? [start] : [];
		if (date === null) continue;
		if (date > end) break;
		n++;
		if (date >= from) out.push(date);
		if (out.length >= MAX_PER_SERIES) break;
	}
	return out;
}

type Raw = {
	uid: string;
	title: string;
	location: string | null;
	start: Stamp | null;
	end: Stamp | null;
	duration: number | null;
	rrule: string | null;
	exdates: Set<string>;
	recurrenceId: string | null;
	cancelled: boolean;
};

function occurrence(raw: Raw, date: string, recurring: boolean, timeZone: string): FeedEvent {
	const start = raw.start as Stamp;
	if (start.time === null) {
		const spanDays = raw.end
			? Math.max(1, dayNumber(raw.end.date) - dayNumber(start.date))
			: raw.duration
				? Math.max(1, Math.round(raw.duration / 1440))
				: 1;
		const endDate = addDays(date, spanDays);
		return {
			key: `${raw.uid}|${date}`,
			title: raw.title,
			location: raw.location,
			allDay: true,
			startDate: date,
			endDate,
			startAt: zonedToUtc(date, '00:00', timeZone),
			endAt: zonedToUtc(endDate, '00:00', timeZone),
			recurring
		};
	}
	const startAt = zonedToUtc(date, start.time, timeZone);
	const length =
		raw.end && raw.end.time !== null
			? zonedToUtc(raw.end.date, raw.end.time, timeZone).getTime() -
				zonedToUtc(start.date, start.time, timeZone).getTime()
			: (raw.duration ?? 0) * 60_000;
	return {
		key: `${raw.uid}|${date}T${start.time}`,
		title: raw.title,
		location: raw.location,
		allDay: false,
		startDate: null,
		endDate: null,
		startAt,
		endAt: new Date(startAt.getTime() + Math.max(0, length)),
		recurring
	};
}

/** Alle Termine, die zwischen `from` und `to` (YYYY-MM-DD, inklusive) beginnen */
export function parseFeed(
	text: string,
	opts: { from: string; to: string; timeZone: string }
): FeedEvent[] {
	const events: Raw[] = [];
	let current: Raw | null = null;
	for (const line of unfold(text)) {
		const prop = parseLine(line);
		if (!prop) continue;
		if (prop.name === 'BEGIN' && prop.value.toUpperCase() === 'VEVENT') {
			current = {
				uid: '',
				title: '',
				location: null,
				start: null,
				end: null,
				duration: null,
				rrule: null,
				exdates: new Set(),
				recurrenceId: null,
				cancelled: false
			};
			continue;
		}
		if (!current) continue;
		switch (prop.name) {
			case 'END':
				if (prop.value.toUpperCase() === 'VEVENT') {
					if (current.start && events.length < MAX_FEED_EVENTS) events.push(current);
					current = null;
				}
				break;
			case 'UID':
				current.uid = prop.value.trim().slice(0, 200);
				break;
			case 'SUMMARY':
				current.title = unescapeText(prop.value).slice(0, 200);
				break;
			case 'LOCATION':
				current.location = unescapeText(prop.value).slice(0, 200) || null;
				break;
			case 'DTSTART':
				current.start = toStamp(prop, opts.timeZone);
				break;
			case 'DTEND':
				current.end = toStamp(prop, opts.timeZone);
				break;
			case 'DURATION':
				current.duration = durationMinutes(prop.value);
				break;
			case 'RRULE':
				current.rrule = prop.value.trim();
				break;
			case 'EXDATE':
				for (const v of prop.value.split(',')) {
					const s = toStamp({ ...prop, value: v }, opts.timeZone);
					if (s) current.exdates.add(s.date);
				}
				break;
			case 'RECURRENCE-ID': {
				const s = toStamp(prop, opts.timeZone);
				current.recurrenceId = s ? s.date : null;
				break;
			}
			case 'STATUS':
				current.cancelled = prop.value.trim().toUpperCase() === 'CANCELLED';
				break;
		}
	}
	// Verschobene oder abgesagte Einzeltermine ersetzen das Vorkommen der Serie
	const moved = new Set(
		events.filter((e) => e.recurrenceId).map((e) => `${e.uid}|${e.recurrenceId}`)
	);
	const out: FeedEvent[] = [];
	for (const raw of events) {
		if (!raw.title) raw.title = 'Termin';
		if (!raw.uid) raw.uid = `${raw.title}|${raw.start?.date}`;
		if (raw.recurrenceId) {
			if (raw.cancelled) continue;
			const start = raw.start as Stamp;
			if (start.date >= opts.from && start.date <= opts.to) {
				out.push(occurrence(raw, start.date, true, opts.timeZone));
			}
			continue;
		}
		if (raw.cancelled) continue;
		const start = raw.start as Stamp;
		const dates = raw.rrule
			? expandRule(start.date, raw.rrule, opts.from, opts.to)
			: start.date >= opts.from && start.date <= opts.to
				? [start.date]
				: [];
		for (const date of dates) {
			if (raw.exdates.has(date) || moved.has(`${raw.uid}|${date}`)) continue;
			out.push(occurrence(raw, date, !!raw.rrule, opts.timeZone));
			if (out.length >= MAX_FEED_EVENTS) return out;
		}
	}
	return out.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}

/** Im „Nur belegt“-Modus bleiben Titel und Ort zu Hause */
export function maskEvent(e: FeedEvent, mode: FeedMode): FeedEvent {
	return mode === 'busy' ? { ...e, title: BUSY_TITLE, location: null } : e;
}
