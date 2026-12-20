/**
 * Feste Tage, nach denen Kinder gern fragen („Wie oft noch schlafen bis Weihnachten?“).
 * Eigene Countdowns der Familie mit gleichem Namen haben Vorrang.
 */
import { addDays } from '#lib/chores/schedule.js';

/** Ostersonntag (gregorianisch, Algorithmus nach Meeus/Jones/Butcher) */
export function easterSunday(year: number): string {
	const a = year % 19;
	const b = Math.floor(year / 100);
	const c = year % 100;
	const d = Math.floor(b / 4);
	const e = b % 4;
	const f = Math.floor((b + 8) / 25);
	const g = Math.floor((b - f + 1) / 3);
	const h = (19 * a + b - d - g + 15) % 30;
	const i = Math.floor(c / 4);
	const k = c % 4;
	const l = (32 + 2 * e + 2 * i - h - k) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const month = Math.floor((h + l - 7 * m + 114) / 31);
	const day = ((h + l - 7 * m + 114) % 31) + 1;
	return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** n-ter Wochentag (0 = Sonntag) im Monat */
function nthWeekday(year: number, month: number, weekday: number, n: number): string {
	const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
	const day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
	return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

type Holiday = { title: string; words: string[]; date: (year: number) => string };

const fixed = (mmdd: string) => (year: number) => `${year}-${mmdd}`;

export const HOLIDAYS: Holiday[] = [
	{
		title: 'Weihnachten',
		words: ['weihnachten', 'heiligabend', 'christkind'],
		date: fixed('12-24')
	},
	{ title: 'Nikolaus', words: ['nikolaus', 'nikolaustag'], date: fixed('12-06') },
	{ title: 'Silvester', words: ['silvester'], date: fixed('12-31') },
	{ title: 'Neujahr', words: ['neujahr'], date: fixed('01-01') },
	{ title: 'Halloween', words: ['halloween'], date: fixed('10-31') },
	{ title: 'Sankt Martin', words: ['martin', 'martinstag', 'laternenumzug'], date: fixed('11-11') },
	{ title: 'Valentinstag', words: ['valentinstag'], date: fixed('02-14') },
	{ title: 'Ostern', words: ['ostern', 'osterhase', 'ostersonntag'], date: easterSunday },
	{
		title: 'Fasching',
		words: ['fasching', 'karneval', 'fastnacht', 'rosenmontag'],
		date: (y) => addDays(easterSunday(y), -48)
	},
	{ title: 'Pfingsten', words: ['pfingsten'], date: (y) => addDays(easterSunday(y), 49) },
	{ title: 'Muttertag', words: ['muttertag'], date: (y) => nthWeekday(y, 5, 0, 2) },
	{ title: 'Vatertag', words: ['vatertag'], date: (y) => addDays(easterSunday(y), 39) }
];

/** Nächstes Datum des Feiertags ab `today` (einschließlich) */
export function nextHoliday(h: Holiday, today: string): string {
	const year = Number(today.slice(0, 4));
	const thisYear = h.date(year);
	return thisYear >= today ? thisYear : h.date(year + 1);
}
