/**
 * Feiertage je Bundesland (lokal berechnet) und Schulferien (aus OpenHolidays, siehe
 * server/holidays.ts). Reine Logik ohne Datenbank, damit sie gut testbar bleibt.
 */
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import { easterSunday } from '#lib/voice/holidays.js';

export const STATES = [
	{ code: 'DE-BW', name: 'Baden-Württemberg' },
	{ code: 'DE-BY', name: 'Bayern' },
	{ code: 'DE-BE', name: 'Berlin' },
	{ code: 'DE-BB', name: 'Brandenburg' },
	{ code: 'DE-HB', name: 'Bremen' },
	{ code: 'DE-HH', name: 'Hamburg' },
	{ code: 'DE-HE', name: 'Hessen' },
	{ code: 'DE-MV', name: 'Mecklenburg-Vorpommern' },
	{ code: 'DE-NI', name: 'Niedersachsen' },
	{ code: 'DE-NW', name: 'Nordrhein-Westfalen' },
	{ code: 'DE-RP', name: 'Rheinland-Pfalz' },
	{ code: 'DE-SL', name: 'Saarland' },
	{ code: 'DE-SN', name: 'Sachsen' },
	{ code: 'DE-ST', name: 'Sachsen-Anhalt' },
	{ code: 'DE-SH', name: 'Schleswig-Holstein' },
	{ code: 'DE-TH', name: 'Thüringen' }
] as const;

export type StateCode = (typeof STATES)[number]['code'];

export function isState(value: unknown): value is StateCode {
	return STATES.some((s) => s.code === value);
}

export function stateName(code: string | null | undefined): string | null {
	return STATES.find((s) => s.code === code)?.name ?? null;
}

export type Holiday = { date: string; name: string };

/** Mittwoch vor dem 23. November */
function repentanceDay(year: number): string {
	let day = `${year}-11-22`;
	while (isoWeekday(day) !== 3) day = addDays(day, -1);
	return day;
}

/**
 * Gesetzliche Feiertage: bundesweit und – mit Bundesland – die landesweiten dazu.
 * Feiertage nur in einzelnen Gemeinden (Mariä Himmelfahrt in Teilen Bayerns, Fronleichnam
 * in Teilen Sachsens und Thüringens, Augsburger Friedensfest) fehlen bewusst: dafür einen
 * ganztägigen Termin „Feiertag“ eintragen.
 */
export function publicHolidays(year: number, state: string | null = null): Holiday[] {
	const easter = easterSunday(year);
	const all: (Holiday & { states?: string[] })[] = [
		{ date: `${year}-01-01`, name: 'Neujahr' },
		{ date: `${year}-01-06`, name: 'Heilige Drei Könige', states: ['BW', 'BY', 'ST'] },
		{ date: `${year}-03-08`, name: 'Frauentag', states: ['BE', 'MV'] },
		{ date: addDays(easter, -2), name: 'Karfreitag' },
		{ date: addDays(easter, 1), name: 'Ostermontag' },
		{ date: `${year}-05-01`, name: 'Tag der Arbeit' },
		{ date: addDays(easter, 39), name: 'Christi Himmelfahrt' },
		{ date: addDays(easter, 50), name: 'Pfingstmontag' },
		{
			date: addDays(easter, 60),
			name: 'Fronleichnam',
			states: ['BW', 'BY', 'HE', 'NW', 'RP', 'SL']
		},
		{ date: `${year}-08-15`, name: 'Mariä Himmelfahrt', states: ['SL'] },
		{ date: `${year}-09-20`, name: 'Weltkindertag', states: ['TH'] },
		{ date: `${year}-10-03`, name: 'Tag der Deutschen Einheit' },
		{
			date: `${year}-10-31`,
			name: 'Reformationstag',
			states: ['BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH']
		},
		{ date: `${year}-11-01`, name: 'Allerheiligen', states: ['BW', 'BY', 'NW', 'RP', 'SL'] },
		{ date: repentanceDay(year), name: 'Buß- und Bettag', states: ['SN'] },
		{ date: `${year}-12-25`, name: '1. Weihnachtstag' },
		{ date: `${year}-12-26`, name: '2. Weihnachtstag' }
	];
	const short = state?.replace(/^DE-/, '') ?? null;
	return all
		.filter((h) => !h.states || (short !== null && h.states.includes(short)))
		.map(({ date, name }) => ({ date, name }))
		.sort((a, b) => a.date.localeCompare(b.date));
}

/** Name des Feiertags an diesem Tag oder null */
export function holidayName(date: string, state: string | null = null): string | null {
	return publicHolidays(Number(date.slice(0, 4)), state).find((h) => h.date === date)?.name ?? null;
}

export type SchoolHoliday = { name: string; start: string; end: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Antwort von OpenHolidays (`/SchoolHolidays`) prüfen und vereinfachen. Unbrauchbare
 * Einträge fallen weg; ein Ende vor dem Beginn ebenso.
 */
export function parseSchoolHolidays(json: unknown): SchoolHoliday[] {
	if (!Array.isArray(json)) throw new Error('Ferien: keine Liste');
	const out: SchoolHoliday[] = [];
	for (const entry of json as unknown[]) {
		if (!entry || typeof entry !== 'object') continue;
		const e = entry as { startDate?: unknown; endDate?: unknown; name?: unknown };
		if (typeof e.startDate !== 'string' || typeof e.endDate !== 'string') continue;
		if (!DATE.test(e.startDate) || !DATE.test(e.endDate) || e.endDate < e.startDate) continue;
		const names = Array.isArray(e.name) ? (e.name as unknown[]) : [];
		const texts = names.filter(
			(n): n is { language: string; text: string } =>
				!!n &&
				typeof n === 'object' &&
				typeof (n as { text?: unknown }).text === 'string' &&
				typeof (n as { language?: unknown }).language === 'string'
		);
		const name = (texts.find((n) => n.language === 'DE') ?? texts[0])?.text.trim().slice(0, 60);
		if (!name) continue;
		out.push({ name, start: e.startDate, end: e.endDate });
	}
	// Doppelte (gleicher Name und Beginn) nur einmal
	const seen = new Set<string>();
	return out
		.filter((h) => {
			const key = `${h.start}|${h.name}`;
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		})
		.sort((a, b) => a.start.localeCompare(b.start));
}

export function schoolHolidayOn(date: string, list: SchoolHoliday[]): SchoolHoliday | null {
	return list.find((h) => h.start <= date && date <= h.end) ?? null;
}

/** Die nächsten Ferien, die noch nicht begonnen haben */
export function nextSchoolHoliday(today: string, list: SchoolHoliday[]): SchoolHoliday | null {
	return list.find((h) => h.start > today) ?? null;
}

export type DayOff = { kind: 'public' | 'school'; name: string; end?: string };

/** Feiertage und Ferien je Tag, für den Kalender */
export function daysOff(
	days: string[],
	state: string | null,
	school: SchoolHoliday[]
): Map<string, DayOff[]> {
	const map = new Map<string, DayOff[]>();
	for (const day of days) {
		const list: DayOff[] = [];
		const holiday = holidayName(day, state);
		if (holiday) list.push({ kind: 'public', name: holiday });
		const ferien = schoolHolidayOn(day, school);
		if (ferien) list.push({ kind: 'school', name: ferien.name, end: ferien.end });
		if (list.length) map.set(day, list);
	}
	return map;
}

/** So viele Tage vorher erinnert FamHub die Eltern an die nächsten Ferien (Betreuung planen) */
export const HEADS_UP_DAYS = 42;

function shortDate(date: string): string {
	return `${Number(date.slice(8, 10))}.${Number(date.slice(5, 7))}.`;
}

export function rangeText(h: Pick<SchoolHoliday, 'start' | 'end'>): string {
	return h.start === h.end ? shortDate(h.start) : `${shortDate(h.start)}–${shortDate(h.end)}`;
}

/** Vorwarnung, wenn die nächsten Ferien genau HEADS_UP_DAYS entfernt sind */
export function headsUp(
	today: string,
	list: SchoolHoliday[]
): { holiday: SchoolHoliday; title: string; body: string } | null {
	const holiday = list.find((h) => h.start === addDays(today, HEADS_UP_DAYS));
	if (!holiday) return null;
	return {
		holiday,
		title: `🏖️ ${holiday.name} in ${HEADS_UP_DAYS / 7} Wochen`,
		body: `${rangeText(holiday)} – Betreuung und Urlaub schon geplant?`
	};
}
