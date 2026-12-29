/**
 * Fristenwächter: Ausweis, TÜV, Verträge, „Abschnitt unterschreiben bis Donnerstag“.
 * Reine Logik ohne Datenbank.
 */
import { addDays } from '#lib/chores/schedule.js';

export const DEADLINE_ICONS = [
	'🪪',
	'🛂',
	'🚗',
	'📄',
	'🛡️',
	'💶',
	'✍️',
	'🏥',
	'💉',
	'🦷',
	'🏫',
	'📦',
	'🔑',
	'📅'
];

/** Wann erinnern: Voreinstellungen statt freier Eingabe */
export const LEAD_PRESETS = [
	{ value: '1', days: [1], label: 'Am Tag vorher' },
	{ value: '7,1', days: [7, 1], label: '1 Woche und 1 Tag vorher' },
	{ value: '30,7,1', days: [30, 7, 1], label: '1 Monat, 1 Woche, 1 Tag vorher' },
	{ value: '90,30,7', days: [90, 30, 7], label: '3 Monate, 1 Monat, 1 Woche vorher' }
] as const;

export const REPEAT_OPTIONS = [
	{ months: 0, label: 'Einmalig' },
	{ months: 1, label: 'Jeden Monat' },
	{ months: 3, label: 'Alle 3 Monate' },
	{ months: 12, label: 'Jedes Jahr' },
	{ months: 24, label: 'Alle 2 Jahre (z. B. TÜV)' },
	{ months: 72, label: 'Alle 6 Jahre (Kinderreisepass)' },
	{ months: 120, label: 'Alle 10 Jahre (Ausweis)' }
] as const;

export const TITLE_MAX = 60;

/** Zettel, die unterschrieben zurück müssen (für die Erinnerung am Vorabend) */
export function needsSignature(d: { title: string; icon: string }): boolean {
	return (
		d.icon === '✍️' ||
		/unterschr|abschnitt|einverst|rueckmeld|rücklauf|ruecklauf|zettel|formular|erlaubnis/i.test(
			d.title.replace(/ü/g, 'ue')
		)
	);
}
export const NOTE_MAX = 200;
export const MAX_DEADLINES = 200;

export function leadPreset(value: string) {
	return LEAD_PRESETS.find((p) => p.value === value) ?? null;
}

export function leadValue(days: number[]): string {
	return LEAD_PRESETS.find((p) => p.days.join(',') === days.join(','))?.value ?? '30,7,1';
}

function dayNumber(date: string): number {
	return Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

/** Tage bis zur Frist (negativ: überfällig) */
export function daysUntil(today: string, due: string): number {
	return dayNumber(due) - dayNumber(today);
}

export type DeadlineTone = 'overdue' | 'soon' | 'later';

export function deadlineTone(today: string, due: string): DeadlineTone {
	const days = daysUntil(today, due);
	if (days < 0) return 'overdue';
	return days <= 7 ? 'soon' : 'later';
}

export function dueLabel(today: string, due: string): string {
	const days = daysUntil(today, due);
	if (days < -1) return `seit ${-days} Tagen überfällig`;
	if (days === -1) return 'seit gestern überfällig';
	if (days === 0) return 'heute';
	if (days === 1) return 'morgen';
	if (days < 60) return `in ${days} Tagen`;
	const months = Math.round(days / 30.4);
	if (months < 24) return `in ${months} Monaten`;
	return `in ${Math.round(days / 365)} Jahren`;
}

/** Datum um Monate verschieben; 31.1. + 1 Monat = 28./29.2. */
export function addMonths(date: string, months: number): string {
	const y = Number(date.slice(0, 4));
	const m = Number(date.slice(5, 7)) - 1 + months;
	const d = Number(date.slice(8, 10));
	const year = y + Math.floor(m / 12);
	const month = ((m % 12) + 12) % 12;
	const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
	return `${year}-${String(month + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/** Nach dem Erledigen: nächste Frist bei Wiederholung, sonst null */
export function nextDue(due: string, repeatMonths: number | null): string | null {
	return repeatMonths && repeatMonths > 0 ? addMonths(due, repeatMonths) : null;
}

export type DeadlineLike = {
	title: string;
	icon: string;
	due: string;
	leadDays: number[];
};

/**
 * Ist heute eine Erinnerung fällig? Gibt den Vorlauf (Tage) zurück oder null. Am Tag der
 * Frist wird immer erinnert.
 */
export function reminderLead(today: string, d: Pick<DeadlineLike, 'due' | 'leadDays'>) {
	const days = daysUntil(today, d.due);
	if (days === 0) return 0;
	return d.leadDays.includes(days) ? days : null;
}

export function reminderText(today: string, d: DeadlineLike, who: string | null) {
	const label = dueLabel(today, d.due);
	const date = `${Number(d.due.slice(8, 10))}.${Number(d.due.slice(5, 7))}.${d.due.slice(0, 4)}`;
	return {
		title: `${d.icon} ${d.title}${who ? ` (${who})` : ''}`,
		body: label === 'heute' ? `Heute fällig (${date})` : `Fällig ${label} – am ${date}`
	};
}

/** Offene Fristen, die bald fällig sind (für die Startseite der App) */
export function upcoming<T extends { due: string; doneAt: Date | null }>(
	list: T[],
	today: string,
	horizon = 14
): T[] {
	const until = addDays(today, horizon);
	return list.filter((d) => !d.doneAt && d.due <= until).sort((a, b) => a.due.localeCompare(b.due));
}
