/** Regeln für Termin-Erinnerungen (rein, ohne Datenbank). */
import { localDate, localTime } from '#lib/time.js';

/** Termine mit Uhrzeit: so viele Minuten vorher erinnern. */
export const REMINDER_LEAD_MINUTES = 30;
/** Ganztägige Termine: an diesem Tag zu dieser Uhrzeit erinnern. */
export const ALL_DAY_REMINDER_TIME = '07:00';

export type ReminderEvent = {
	title: string;
	location: string | null;
	allDay: boolean;
	startDate: string | null;
	startAt: Date;
	endAt: Date;
	/** Nur-Lese-Kalender (z. B. Feiertage) erinnern nicht an ganztägige Einträge */
	writable: boolean;
};

export function reminderDue(e: ReminderEvent, now: Date, timeZone: string): boolean {
	if (e.allDay) {
		return (
			e.writable &&
			e.startDate === localDate(now, timeZone) &&
			localTime(now, timeZone) >= ALL_DAY_REMINDER_TIME
		);
	}
	const ms = e.startAt.getTime() - now.getTime();
	return ms > 0 && ms <= REMINDER_LEAD_MINUTES * 60_000;
}

export function reminderText(
	e: ReminderEvent,
	now: Date,
	timeZone: string
): { title: string; body: string } {
	const where = e.location ? ` · ${e.location}` : '';
	if (e.allDay) return { title: `📅 Heute: ${e.title}`, body: `Ganztägig${where}` };
	const minutes = Math.max(1, Math.round((e.startAt.getTime() - now.getTime()) / 60_000));
	const start = localTime(e.startAt, timeZone);
	const end = localTime(e.endAt, timeZone);
	return { title: `📅 ${e.title}`, body: `In ${minutes} Min. · ${start}–${end} Uhr${where}` };
}
