/**
 * Kleiner iCalendar-Leser (RFC 5545) für Abfuhrkalender: ganztägige Termine,
 * einfache Wiederholungen (RRULE mit FREQ/INTERVAL/COUNT/UNTIL), EXDATE,
 * verschobene Einzeltermine (RECURRENCE-ID) und abgesagte Termine.
 */
import { addDays, dayNumber } from '#lib/chores/schedule.js';
import { localDate } from '#lib/time.js';

export type IcsOccurrence = { date: string; summary: string };

type Prop = { name: string; params: Record<string, string>; value: string };

const MAX_OCCURRENCES_PER_EVENT = 1000;
/** Schutz vor präparierten Kalendern: echte Abfuhrkalender haben ein paar hundert Termine. */
export const MAX_EVENTS = 5000;
export const MAX_OCCURRENCES = 5000;

function unfold(text: string): string[] {
	return text
		.replace(/\r\n|\r/g, '\n')
		.replace(/\n[ \t]/g, '')
		.split('\n');
}

function parseLine(line: string): Prop | null {
	// Doppelpunkt in Parameterwerten (in Anführungszeichen) überspringen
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
		.trim();
}

/** „20261221“ oder „20261221T060000Z“ → Datum in der Zeitzone der Familie */
function toDate(value: string, timeZone: string): string | null {
	const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
	if (!m) return null;
	const [, y, mo, d, h, mi, s, z] = m;
	if (z) {
		return localDate(new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)), timeZone);
	}
	return `${y}-${mo}-${d}`;
}

function addMonths(date: string, months: number): string | null {
	const [y, m, d] = date.split('-').map(Number);
	const total = y * 12 + (m - 1) + months;
	const year = Math.floor(total / 12);
	const month = (total % 12) + 1;
	const candidate = new Date(Date.UTC(year, month - 1, d));
	// 31. eines Monats ohne 31. Tag: auslassen (wie RFC 5545)
	if (candidate.getUTCMonth() !== month - 1) return null;
	return `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function expand(
	start: string,
	rrule: string | undefined,
	from: string,
	to: string,
	timeZone: string
): string[] {
	if (!rrule) return [start];
	const parts = Object.fromEntries(
		rrule.split(';').map((p) => {
			const [k, v = ''] = p.split('=');
			return [k.toUpperCase(), v];
		})
	);
	const freq = parts.FREQ;
	const interval = Math.max(1, Number(parts.INTERVAL) || 1);
	const count = parts.COUNT ? Number(parts.COUNT) : Infinity;
	const until = parts.UNTIL ? toDate(parts.UNTIL, timeZone) : null;
	const end = until && until < to ? until : to;
	const dates: string[] = [];
	// Tägliche und wöchentliche Serien springen direkt in den Zeitraum, statt ab einem
	// (womöglich jahrzehntealten) Startdatum jeden Termin durchzuzählen.
	const stepDays = freq === 'DAILY' ? interval : freq === 'WEEKLY' ? 7 * interval : 0;
	const skipped = stepDays
		? Math.max(0, Math.floor((dayNumber(from) - dayNumber(start)) / stepDays))
		: 0;
	for (
		let i = skipped, n = skipped;
		n < count && i < skipped + MAX_OCCURRENCES_PER_EVENT * 4;
		i++
	) {
		let date: string | null;
		if (freq === 'DAILY') date = addDays(start, i * interval);
		else if (freq === 'WEEKLY') date = addDays(start, i * 7 * interval);
		else if (freq === 'MONTHLY') date = addMonths(start, i * interval);
		else if (freq === 'YEARLY') date = addMonths(start, i * 12 * interval);
		else return [start];
		if (date === null) continue;
		if (date > end) break;
		n++;
		if (date >= from) dates.push(date);
		if (dates.length >= MAX_OCCURRENCES_PER_EVENT) break;
	}
	return dates;
}

/** Alle Termine zwischen `from` und `to` (inklusive, YYYY-MM-DD). */
export function parseIcs(
	text: string,
	opts: { from: string; to: string; timeZone: string }
): IcsOccurrence[] {
	type Raw = {
		uid: string;
		summary: string;
		start: string | null;
		rrule?: string;
		exdates: string[];
		recurrenceId: string | null;
		cancelled: boolean;
	};
	const events: Raw[] = [];
	let current: Raw | null = null;
	for (const line of unfold(text)) {
		const prop = parseLine(line);
		if (!prop) continue;
		if (prop.name === 'BEGIN' && prop.value.toUpperCase() === 'VEVENT') {
			if (events.length >= MAX_EVENTS) break;
			current = {
				uid: '',
				summary: '',
				start: null,
				exdates: [],
				recurrenceId: null,
				cancelled: false
			};
			continue;
		}
		if (!current) continue;
		switch (prop.name) {
			case 'END':
				if (prop.value.toUpperCase() === 'VEVENT') {
					events.push(current);
					current = null;
				}
				break;
			case 'UID':
				current.uid = prop.value;
				break;
			case 'SUMMARY':
				current.summary = unescapeText(prop.value);
				break;
			case 'DTSTART':
				// Ohne „Z“ (auch mit TZID) ist das Datum schon das örtliche
				current.start = toDate(prop.value, opts.timeZone);
				break;
			case 'RRULE':
				current.rrule = prop.value;
				break;
			case 'EXDATE':
				for (const v of prop.value.split(',')) {
					const d = toDate(v, opts.timeZone);
					if (d) current.exdates.push(d);
				}
				break;
			case 'RECURRENCE-ID':
				current.recurrenceId = toDate(prop.value, opts.timeZone);
				break;
			case 'STATUS':
				current.cancelled = prop.value.toUpperCase() === 'CANCELLED';
				break;
		}
	}

	// Verschobene oder abgesagte Einzeltermine ersetzen das Original der Serie
	const overridden = new Map<string, Set<string>>();
	for (const e of events) {
		if (e.recurrenceId && e.uid) {
			const set = overridden.get(e.uid) ?? new Set<string>();
			set.add(e.recurrenceId);
			overridden.set(e.uid, set);
		}
	}

	const result: IcsOccurrence[] = [];
	for (const e of events) {
		if (!e.start || e.cancelled || !e.summary) continue;
		const skip = new Set([...e.exdates, ...(e.recurrenceId ? [] : (overridden.get(e.uid) ?? []))]);
		const dates = e.recurrenceId
			? [e.start]
			: expand(e.start, e.rrule, opts.from, opts.to, opts.timeZone);
		for (const date of dates) {
			if (date < opts.from || date > opts.to || skip.has(date)) continue;
			result.push({ date, summary: e.summary });
		}
		if (result.length >= MAX_OCCURRENCES) break;
	}
	return result.sort((a, b) => dayNumber(a.date) - dayNumber(b.date));
}
