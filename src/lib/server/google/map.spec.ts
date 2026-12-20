import { describe, expect, it } from 'vitest';
import { fromGoogle, toGoogle } from './map';

describe('Google-Termine umwandeln', () => {
	it('ganztägig, Ende exklusiv', () => {
		const e = fromGoogle(
			{ id: 'a', summary: 'Ferien', start: { date: '2026-12-21' }, end: { date: '2026-12-24' } },
			'Europe/Berlin'
		)!;
		expect(e.allDay).toBe(true);
		expect(e.startAt.toISOString()).toBe('2026-12-20T23:00:00.000Z');
		expect(e.endAt.toISOString()).toBe('2026-12-23T23:00:00.000Z');
		expect(toGoogle(e, 'Europe/Berlin').end).toEqual({ date: '2026-12-24', dateTime: null });
	});

	it('mit Uhrzeit und Serie', () => {
		const e = fromGoogle(
			{
				id: 'b',
				summary: '  Turnen ',
				start: { dateTime: '2026-12-22T16:00:00+01:00' },
				end: { dateTime: '2026-12-22T17:00:00+01:00' },
				recurringEventId: 'serie'
			},
			'Europe/Berlin'
		)!;
		expect(e.title).toBe('Turnen');
		expect(e.recurring).toBe(true);
		expect(e.startAt.toISOString()).toBe('2026-12-22T15:00:00.000Z');
		expect(toGoogle(e, 'Europe/Berlin').start).toEqual({
			dateTime: '2026-12-22T15:00:00.000Z',
			timeZone: 'Europe/Berlin',
			date: null
		});
	});

	it('ignoriert abgesagte und kaputte Termine', () => {
		expect(fromGoogle({ id: 'c', status: 'cancelled' }, 'Europe/Berlin')).toBeNull();
		expect(
			fromGoogle({ id: 'd', start: { dateTime: 'x' }, end: { dateTime: 'y' } }, 'UTC')
		).toBeNull();
		expect(fromGoogle({ id: 'e', start: {}, end: {} }, 'UTC')).toBeNull();
		expect(
			fromGoogle({ id: 'f', start: { date: '2026-01-01' }, end: { date: '2026-01-02' } }, 'UTC')!
				.title
		).toBe('(ohne Titel)');
	});
});
