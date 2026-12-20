import { describe, expect, it } from 'vitest';
import { reminderDue, reminderText, type ReminderEvent } from './reminders';

const TZ = 'Europe/Berlin';
const timed: ReminderEvent = {
	title: 'Fußball',
	location: 'Sportplatz',
	allDay: false,
	startDate: null,
	// 16:00–17:30 Berliner Zeit (Winterzeit = UTC+1)
	startAt: new Date('2026-12-21T15:00:00Z'),
	endAt: new Date('2026-12-21T16:30:00Z'),
	writable: true
};
const allDay: ReminderEvent = {
	...timed,
	title: 'Omas Geburtstag',
	location: null,
	allDay: true,
	startDate: '2026-12-21',
	startAt: new Date('2026-12-20T23:00:00Z'),
	endAt: new Date('2026-12-21T23:00:00Z')
};

describe('Termin-Erinnerungen', () => {
	it('erinnert 30 Minuten vor Terminen mit Uhrzeit', () => {
		expect(reminderDue(timed, new Date('2026-12-21T14:29:00Z'), TZ)).toBe(false);
		expect(reminderDue(timed, new Date('2026-12-21T14:30:00Z'), TZ)).toBe(true);
		expect(reminderDue(timed, new Date('2026-12-21T14:59:00Z'), TZ)).toBe(true);
		expect(reminderDue(timed, new Date('2026-12-21T15:00:00Z'), TZ)).toBe(false);
	});

	it('erinnert an ganztägige Termine morgens um 7 Uhr', () => {
		expect(reminderDue(allDay, new Date('2026-12-21T05:59:00Z'), TZ)).toBe(false);
		expect(reminderDue(allDay, new Date('2026-12-21T06:00:00Z'), TZ)).toBe(true);
		expect(reminderDue(allDay, new Date('2026-12-21T22:30:00Z'), TZ)).toBe(true);
		expect(reminderDue(allDay, new Date('2026-12-22T06:00:00Z'), TZ)).toBe(false);
		expect(reminderDue({ ...allDay, writable: false }, new Date('2026-12-21T06:00:00Z'), TZ)).toBe(
			false
		);
	});

	it('formuliert kurz und verständlich', () => {
		expect(reminderText(timed, new Date('2026-12-21T14:30:00Z'), TZ)).toEqual({
			title: '📅 Fußball',
			body: 'In 30 Min. · 16:00–17:30 Uhr · Sportplatz'
		});
		expect(reminderText(allDay, new Date('2026-12-21T06:00:00Z'), TZ)).toEqual({
			title: '📅 Heute: Omas Geburtstag',
			body: 'Ganztägig'
		});
	});
});
