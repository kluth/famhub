export type Recurrence =
	'once' | 'daily' | 'weekdays' | 'weekly' | 'weeks' | 'interval' | 'monthly' | 'yearly';
export type Assignment = 'each' | 'rotating' | 'anyone' | 'pool';

/** Wann eine Aufgabe überhaupt dran sein kann (P15: Rhythmus, Saison, Zeitraum) */
export interface ChoreTiming {
	recurrence: Recurrence;
	/** 1 = Montag … 7 = Sonntag (nur bei `weekdays`) */
	weekdays: number[];
	/** Alle N Tage (nur bei `interval`) */
	everyDays?: number | null;
	/** Alle N Wochen, irgendwann in der Woche (nur bei `weeks`) */
	everyWeeks?: number | null;
	/** Ab diesem Tag (YYYY-MM-DD); gibt bei `interval`, `monthly`, `yearly` den Takt vor */
	anchor?: string | null;
	/** Nur in diesen Monaten (1–12); leer = immer */
	months?: number[];
	/** Bis einschließlich (YYYY-MM-DD) */
	until?: string | null;
}

export interface ChoreRule extends ChoreTiming {
	assignment: Assignment;
	assigneeIds: string[];
}

/** So viele Tage bleibt eine jährliche Aufgabe stehen, bis sie erledigt ist */
export const YEARLY_WINDOW_DAYS = 30;
export const MAX_EVERY_DAYS = 365;
export const MAX_EVERY_WEEKS = 52;

export const WEEKDAYS = [
	{ value: 1, short: 'Mo', long: 'Montag' },
	{ value: 2, short: 'Di', long: 'Dienstag' },
	{ value: 3, short: 'Mi', long: 'Mittwoch' },
	{ value: 4, short: 'Do', long: 'Donnerstag' },
	{ value: 5, short: 'Fr', long: 'Freitag' },
	{ value: 6, short: 'Sa', long: 'Samstag' },
	{ value: 7, short: 'So', long: 'Sonntag' }
] as const;

const DAY_MS = 86_400_000;

/** Tage seit 1970-01-01 für ein Datum YYYY-MM-DD (zeitzonenunabhängig). */
export function dayNumber(date: string): number {
	const [y, m, d] = date.split('-').map(Number);
	return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function fromDayNumber(n: number): string {
	return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

/** ISO-Wochentag: 1 = Montag … 7 = Sonntag. 1970-01-01 war ein Donnerstag. */
export function isoWeekday(date: string): number {
	return ((((dayNumber(date) + 3) % 7) + 7) % 7) + 1;
}

/** Montag der Woche, in der `date` liegt. */
export function weekStart(date: string): string {
	return fromDayNumber(dayNumber(date) - isoWeekday(date) + 1);
}

export function addDays(date: string, days: number): string {
	return fromDayNumber(dayNumber(date) + days);
}

const daysInMonth = (year: number, month: number) =>
	new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Beginn des Fensters „alle N Tage“, in dem `date` liegt */
export function intervalStart(rule: ChoreTiming, date: string): string {
	const n = Math.max(1, rule.everyDays ?? 1);
	const anchor = dayNumber(rule.anchor ?? '2026-01-05');
	const offset = dayNumber(date) - anchor;
	return fromDayNumber(anchor + Math.floor(offset / n) * n);
}

/**
 * „Alle N Wochen“: Montag der Woche, mit der der laufende Zeitraum beginnt. Fällig ist die
 * Aufgabe irgendwann in dieser ersten Woche; danach bleibt sie bis zum Ende des Zeitraums
 * als überfällig stehen, bis sie erledigt ist.
 */
export function weeksStart(rule: ChoreTiming, date: string): string {
	const n = Math.max(1, rule.everyWeeks ?? 1) * 7;
	const anchor = dayNumber(weekStart(rule.anchor ?? '2026-01-05'));
	const offset = dayNumber(date) - anchor;
	return fromDayNumber(anchor + Math.floor(offset / n) * n);
}

/** Beginn des jährlichen Fensters, in dem `date` liegt – oder null */
function yearlyStart(rule: ChoreTiming, date: string): string | null {
	const anchor = rule.anchor ?? `${date.slice(0, 4)}-01-01`;
	const [, m, d] = anchor.split('-').map(Number);
	const year = Number(date.slice(0, 4));
	for (const y of [year, year - 1]) {
		const start = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(d, daysInMonth(y, m))).padStart(2, '0')}`;
		const offset = dayNumber(date) - dayNumber(start);
		if (offset >= 0 && offset < YEARLY_WINDOW_DAYS) return start;
	}
	return null;
}

export function occursOn(rule: ChoreTiming, date: string): boolean {
	if (rule.until && date > rule.until) return false;
	if (rule.months?.length && !rule.months.includes(Number(date.slice(5, 7)))) return false;
	if (rule.anchor && date < (rule.recurrence === 'weeks' ? weekStart(rule.anchor) : rule.anchor))
		return false;
	switch (rule.recurrence) {
		case 'weekdays':
			return rule.weekdays.includes(isoWeekday(date));
		case 'monthly': {
			const want = Number((rule.anchor ?? '2026-01-01').slice(8, 10));
			const [y, m, d] = date.split('-').map(Number);
			return d >= Math.min(want, daysInMonth(y, m));
		}
		case 'yearly':
			return yearlyStart(rule, date) !== null;
		default:
			return true;
	}
}

/** Zeitraum, in dem eine Aufgabe einmal erledigt wird. */
export function periodKey(rule: ChoreTiming, date: string): string {
	switch (rule.recurrence) {
		case 'once':
			return 'once';
		case 'weekly':
			return `W${weekStart(date)}`;
		case 'interval':
			return `I${intervalStart(rule, date)}`;
		case 'weeks':
			return `V${weeksStart(rule, date)}`;
		case 'monthly':
			return `M${date.slice(0, 7)}`;
		case 'yearly':
			return `Y${yearlyStart(rule, date) ?? date}`;
		default:
			return date;
	}
}

/** Laufende Nummer des Vorkommens – Grundlage für die Rotation. */
export function occurrenceIndex(rule: ChoreTiming, date: string) {
	const day = dayNumber(date);
	switch (rule.recurrence) {
		case 'once':
			return 0;
		case 'daily':
			return day;
		case 'interval':
			return Math.floor(dayNumber(intervalStart(rule, date)) / Math.max(1, rule.everyDays ?? 1));
		case 'weeks':
			return Math.floor(
				dayNumber(weeksStart(rule, date)) / (Math.max(1, rule.everyWeeks ?? 1) * 7)
			);
		case 'monthly':
			return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
		case 'yearly':
			return Number((yearlyStart(rule, date) ?? date).slice(0, 4));
		case 'weekly':
			return Math.floor((day + 3) / 7);
		case 'weekdays': {
			const days = [...new Set(rule.weekdays)].sort((a, b) => a - b);
			if (days.length === 0) return 0;
			const week = Math.floor((day + 3) / 7);
			const pos = Math.max(0, days.indexOf(isoWeekday(date)));
			return week * days.length + pos;
		}
	}
}

/**
 * Wer ist in diesem Zeitraum dran?
 * - each: alle Zugeordneten, jeder für sich
 * - rotating: reihum genau einer
 * - anyone: wer zuerst kommt (die Ausgewählten sind gemeint, abhaken darf jeder)
 */
export function assigneesFor(rule: ChoreRule, date: string): string[] {
	// Pool: niemand ist eingeteilt – wer mag, nimmt sich die Aufgabe
	if (rule.assignment === 'pool') return [];
	if (rule.assignment === 'anyone') return rule.assigneeIds;
	if (rule.assignment === 'each' || rule.assigneeIds.length <= 1) return rule.assigneeIds;
	const n = rule.assigneeIds.length;
	return [rule.assigneeIds[((occurrenceIndex(rule, date) % n) + n) % n]];
}

/** Slot der Erledigung: bei „jeder“ pro Mitglied, sonst einer für alle. */
export function slotFor(rule: Pick<ChoreRule, 'assignment'>, memberId: string): string {
	return rule.assignment === 'each' ? memberId : 'all';
}

/** Darf `memberId` die Aufgabe am Tag `date` für sich abhaken? */
export function canDo(rule: ChoreRule, date: string, memberId: string): boolean {
	if (!occursOn(rule, date)) return false;
	// „Wer zuerst kommt“ ist für alle frei: die Ausgewählten sind gemeint, abhaken darf jeder
	if (rule.assignment === 'anyone' || rule.assignment === 'pool') return true;
	return assigneesFor(rule, date).includes(memberId);
}

const MONTHS_SHORT = [
	'Jan',
	'Feb',
	'Mär',
	'Apr',
	'Mai',
	'Jun',
	'Jul',
	'Aug',
	'Sep',
	'Okt',
	'Nov',
	'Dez'
];
const dm = (date: string) => `${Number(date.slice(8, 10))}.${Number(date.slice(5, 7))}.`;

/** „Mär–Okt“ für zusammenhängende Monate, sonst „Jan, Mär, Mai“ */
export function describeMonths(months: number[]): string {
	const list = [...new Set(months)].sort((a, b) => a - b);
	if (!list.length || list.length === 12) return '';
	const run = list.every((m, i) => i === 0 || m === list[i - 1] + 1);
	return run && list.length > 2
		? `${MONTHS_SHORT[list[0] - 1]}–${MONTHS_SHORT[list.at(-1)! - 1]}`
		: list.map((m) => MONTHS_SHORT[m - 1]).join(', ');
}

/** Rhythmus mit Saison und Zeitraum: „Alle 14 Tage · Mär–Okt · bis 6.1.“ */
export function describeTiming(rule: ChoreTiming & { skipRain?: boolean }): string {
	const parts = [describeSchedule(rule)];
	const months = describeMonths(rule.months ?? []);
	if (months) parts.push(`nur ${months}`);
	if (rule.until) parts.push(`bis ${dm(rule.until)}`);
	if (rule.skipRain) parts.push('nicht bei Regen');
	return parts.join(' · ');
}

export function describeSchedule(rule: ChoreTiming): string {
	switch (rule.recurrence) {
		case 'once':
			return 'Einmalig';
		case 'interval':
			return rule.everyDays === 1 ? 'Täglich' : `Alle ${rule.everyDays ?? 1} Tage`;
		case 'monthly':
			return `Monatlich ab dem ${Number((rule.anchor ?? '2026-01-01').slice(8, 10))}.`;
		case 'yearly':
			return `Jährlich ab ${dm(rule.anchor ?? '2026-01-01')}`;
		case 'daily':
			return 'Täglich';
		case 'weekly':
			return 'Einmal pro Woche';
		case 'weeks':
			return (rule.everyWeeks ?? 1) <= 1
				? 'Einmal pro Woche'
				: `Alle ${rule.everyWeeks} Wochen, irgendwann in der Woche`;
		case 'weekdays': {
			const days = [...new Set(rule.weekdays)].sort((a, b) => a - b);
			if (days.join() === '1,2,3,4,5') return 'Mo–Fr';
			if (days.join() === '6,7') return 'Am Wochenende';
			return WEEKDAYS.filter((w) => days.includes(w.value))
				.map((w) => w.short)
				.join(', ');
		}
	}
}

export function describeAssignment(assignment: Assignment): string {
	return {
		each: 'Jeder für sich',
		rotating: 'Reihum',
		anyone: 'Wer zuerst kommt',
		pool: 'Aufgaben-Pool'
	}[assignment];
}

// ---------------------------------------------------------------------------
// Runden: Aufgaben, die mehrmals im Zeitraum anfallen (Wäsche, Spülmaschine, Müll raus)

/** Höchstens so viele Runden je Zeitraum */
export const MAX_ROUNDS = 12;

export interface RoundRule {
	/** Feste Anzahl je Zeitraum (mindestens 1) */
	rounds: number;
	/** Steigt mit dem Haushalt: eine Runde je so vielen Personen (null = feste Anzahl) */
	roundsPer?: number | null;
}

/** Wie viele Runden heute anfallen – bei „je N Personen“ nach den Anwesenden */
export function roundsFor(rule: RoundRule, people: number): number {
	const n = rule.roundsPer
		? Math.ceil(Math.max(1, people) / Math.max(1, rule.roundsPer))
		: rule.rounds;
	return Math.min(MAX_ROUNDS, Math.max(1, Math.floor(n) || 1));
}

/** Slot einer Runde: die erste behält den alten Namen („all“ bzw. Mitglied), dann „all#2“ … */
export function roundSlot(base: string, round: number): string {
	return round <= 1 ? base : `${base}#${round}`;
}

/** Runde aus dem Slot („all#3“ → 3, „all“ → 1) */
export function roundOf(slot: string): number {
	const m = /#(\d+)$/.exec(slot);
	return m ? Number(m[1]) : 1;
}

/** Erste Runde, deren Slot noch frei ist (oder null, wenn alle vergeben sind) */
export function nextRound(base: string, total: number, taken: Iterable<string>): number | null {
	const used = new Set(taken);
	for (let k = 1; k <= total; k++) if (!used.has(roundSlot(base, k))) return k;
	return null;
}

/** „3× pro Tag“, „1× je 2 Personen pro Woche“ – leer bei einer festen Runde */
export function describeRounds(rule: RoundRule & { recurrence: Recurrence }): string {
	const per =
		rule.recurrence === 'once'
			? ''
			: rule.recurrence === 'weekly'
				? ' pro Woche'
				: rule.recurrence === 'monthly'
					? ' pro Monat'
					: rule.recurrence === 'yearly'
						? ' im Jahr'
						: rule.recurrence === 'interval'
							? ' je Mal'
							: ' pro Tag';
	if (rule.roundsPer) {
		return `1× je ${rule.roundsPer === 1 ? 'Person' : `${rule.roundsPer} Personen`}${per}`;
	}
	return rule.rounds > 1 ? `${rule.rounds}×${per}` : '';
}
