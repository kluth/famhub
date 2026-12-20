export type Recurrence = 'once' | 'daily' | 'weekdays' | 'weekly';
export type Assignment = 'each' | 'rotating' | 'anyone';

export interface ChoreRule {
	recurrence: Recurrence;
	/** 1 = Montag … 7 = Sonntag (nur bei `weekdays`) */
	weekdays: number[];
	assignment: Assignment;
	assigneeIds: string[];
}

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

export function occursOn(rule: Pick<ChoreRule, 'recurrence' | 'weekdays'>, date: string): boolean {
	if (rule.recurrence === 'weekdays') return rule.weekdays.includes(isoWeekday(date));
	return true;
}

/** Zeitraum, in dem eine Aufgabe einmal erledigt wird. */
export function periodKey(rule: Pick<ChoreRule, 'recurrence'>, date: string): string {
	switch (rule.recurrence) {
		case 'once':
			return 'once';
		case 'weekly':
			return `W${weekStart(date)}`;
		default:
			return date;
	}
}

/** Laufende Nummer des Vorkommens – Grundlage für die Rotation. */
export function occurrenceIndex(rule: Pick<ChoreRule, 'recurrence' | 'weekdays'>, date: string) {
	const day = dayNumber(date);
	switch (rule.recurrence) {
		case 'once':
			return 0;
		case 'daily':
			return day;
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
 * - anyone: wer zuerst kommt (leere Liste = alle dürfen)
 */
export function assigneesFor(rule: ChoreRule, date: string): string[] {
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
	if (rule.assignment === 'anyone' && rule.assigneeIds.length === 0) return true;
	return assigneesFor(rule, date).includes(memberId);
}

export function describeSchedule(rule: Pick<ChoreRule, 'recurrence' | 'weekdays'>): string {
	switch (rule.recurrence) {
		case 'once':
			return 'Einmalig';
		case 'daily':
			return 'Täglich';
		case 'weekly':
			return 'Einmal pro Woche';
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
	return { each: 'Jeder für sich', rotating: 'Reihum', anyone: 'Wer zuerst kommt' }[assignment];
}
