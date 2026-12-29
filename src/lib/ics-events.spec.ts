import { describe, expect, it } from 'vitest';
import { durationMinutes, expandRule, isFeedMode, maskEvent, parseFeed } from './ics-events';

const TZ = 'Europe/Berlin';
const cal = (...events: string[]) =>
	['BEGIN:VCALENDAR', 'VERSION:2.0', ...events, 'END:VCALENDAR'].join('\r\n');
const ev = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');
const opts = { from: '2027-03-01', to: '2027-03-31', timeZone: TZ };

describe('Kalender-Abos: Termine lesen (P16)', () => {
	it('Termin mit TZID, UTC und Dauer', () => {
		const text = cal(
			ev(
				'UID:a',
				'SUMMARY:Frühdienst\\, Station 3',
				'LOCATION:Klinikum',
				'DTSTART;TZID=W. Europe Standard Time:20270302T060000',
				'DTEND;TZID=W. Europe Standard Time:20270302T141500'
			),
			ev('UID:b', 'SUMMARY:Call', 'DTSTART:20270303T090000Z', 'DURATION:PT45M'),
			ev('UID:c', 'SUMMARY:Alt', 'DTSTART:20270201T090000Z')
		);
		const [früh, call] = parseFeed(text, opts);
		expect(früh).toMatchObject({
			key: 'a|2027-03-02T06:00',
			title: 'Frühdienst, Station 3',
			location: 'Klinikum',
			allDay: false
		});
		expect(früh.startAt.toISOString()).toBe('2027-03-02T05:00:00.000Z');
		expect(früh.endAt.toISOString()).toBe('2027-03-02T13:15:00.000Z');
		expect(call.startAt.toISOString()).toBe('2027-03-03T09:00:00.000Z');
		expect(call.endAt.toISOString()).toBe('2027-03-03T09:45:00.000Z');
		expect(parseFeed(text, opts)).toHaveLength(2);
	});

	it('ganztägig über mehrere Tage', () => {
		const [u] = parseFeed(
			cal(
				ev('UID:u', 'SUMMARY:Urlaub', 'DTSTART;VALUE=DATE:20270310', 'DTEND;VALUE=DATE:20270313')
			),
			opts
		);
		expect(u).toMatchObject({ allDay: true, startDate: '2027-03-10', endDate: '2027-03-13' });
		expect(u.startAt.toISOString()).toBe('2027-03-09T23:00:00.000Z');
	});

	it('wöchentliche Serie mit BYDAY, EXDATE, verschobenem und abgesagtem Termin', () => {
		const text = cal(
			ev(
				'UID:s',
				'SUMMARY:Spätdienst',
				'DTSTART;TZID=Europe/Berlin:20270215T140000',
				'DTEND;TZID=Europe/Berlin:20270215T220000',
				'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270317T235959Z',
				'EXDATE;TZID=Europe/Berlin:20270303T140000'
			),
			ev(
				'UID:s',
				'RECURRENCE-ID;TZID=Europe/Berlin:20270308T140000',
				'SUMMARY:Spätdienst (getauscht)',
				'DTSTART;TZID=Europe/Berlin:20270309T140000',
				'DTEND;TZID=Europe/Berlin:20270309T220000'
			),
			ev(
				'UID:s',
				'RECURRENCE-ID;TZID=Europe/Berlin:20270310T140000',
				'STATUS:CANCELLED',
				'DTSTART;TZID=Europe/Berlin:20270310T140000'
			)
		);
		const list = parseFeed(text, opts);
		expect(list.map((e) => `${e.startAt.toISOString().slice(0, 10)} ${e.title}`)).toEqual([
			'2027-03-01 Spätdienst',
			'2027-03-09 Spätdienst (getauscht)',
			'2027-03-15 Spätdienst',
			'2027-03-17 Spätdienst'
		]);
		expect(list.every((e) => e.recurring)).toBe(true);
	});

	it('Wiederholungsregeln', () => {
		expect(
			expandRule('2027-01-04', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO', '2027-03-01', '2027-03-31')
		).toEqual(['2027-03-01', '2027-03-15', '2027-03-29']);
		expect(expandRule('2027-02-27', 'FREQ=DAILY;COUNT=4', '2027-03-01', '2027-03-31')).toEqual([
			'2027-03-01',
			'2027-03-02'
		]);
		expect(
			expandRule('2027-03-01', 'FREQ=WEEKLY;BYDAY=TU,TH;COUNT=3', '2027-03-01', '2027-03-31')
		).toEqual(['2027-03-02', '2027-03-04', '2027-03-09']);
		expect(expandRule('2026-01-31', 'FREQ=MONTHLY', '2027-03-01', '2027-03-31')).toEqual([
			'2027-03-31'
		]);
		expect(expandRule('2027-03-05', 'FREQ=HOURLY', '2027-03-01', '2027-03-31')).toEqual([
			'2027-03-05'
		]);
	});

	it('Dauer, Modus und Maske', () => {
		expect(durationMinutes('PT1H30M')).toBe(90);
		expect(durationMinutes('P1D')).toBe(1440);
		expect(durationMinutes('P1W')).toBe(10080);
		expect(durationMinutes('P')).toBe(null);
		expect(durationMinutes('-PT1H')).toBe(null);
		expect(isFeedMode('busy')).toBe(true);
		expect(isFeedMode('x')).toBe(false);
		const [e] = parseFeed(
			cal(ev('UID:x', 'SUMMARY:Arzt Dr. M.', 'LOCATION:Praxis', 'DTSTART:20270305T080000Z')),
			opts
		);
		expect(maskEvent(e, 'busy')).toMatchObject({ title: 'Belegt', location: null });
		expect(maskEvent(e, 'full')).toBe(e);
	});
});
