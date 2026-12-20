import { describe, expect, it } from 'vitest';
import {
	dayLabel,
	eventColor,
	eventDays,
	groupByDay,
	monthGrid,
	shiftMonth,
	timeLabel,
	weekDays,
	type ViewEvent
} from './view';

const TZ = 'Europe/Berlin';
const base: ViewEvent = {
	id: '1',
	title: 'X',
	allDay: false,
	startDate: null,
	endDate: null,
	startAt: new Date('2026-12-21T15:00:00Z'),
	endAt: new Date('2026-12-21T16:30:00Z'),
	memberIds: [],
	calendarMemberId: null,
	calendarColor: '#000000'
};

describe('Kalender-Ansicht', () => {
	it('Tage eines Termins', () => {
		expect(eventDays(base, TZ)).toEqual(['2026-12-21']);
		const overnight = {
			...base,
			startAt: new Date('2026-12-21T21:00:00Z'),
			endAt: new Date('2026-12-22T07:00:00Z')
		};
		expect(eventDays(overnight, TZ)).toEqual(['2026-12-21', '2026-12-22']);
		const toMidnight = { ...base, endAt: new Date('2026-12-21T23:00:00Z') };
		expect(eventDays(toMidnight, TZ)).toEqual(['2026-12-21']);
		const holiday = { ...base, allDay: true, startDate: '2026-12-23', endDate: '2026-12-26' };
		expect(eventDays(holiday, TZ)).toEqual(['2026-12-23', '2026-12-24', '2026-12-25']);
	});

	it('Zeitangaben', () => {
		expect(timeLabel(base, '2026-12-21', TZ)).toBe('16:00–17:30');
		const overnight = {
			...base,
			startAt: new Date('2026-12-21T21:00:00Z'),
			endAt: new Date('2026-12-22T07:00:00Z')
		};
		expect(timeLabel(overnight, '2026-12-21', TZ)).toBe('ab 22:00');
		expect(timeLabel(overnight, '2026-12-22', TZ)).toBe('bis 08:00');
	});

	it('Farbe nach Person', () => {
		const members = [
			{ id: 'a', color: '#aa0000' },
			{ id: 'b', color: '#00bb00' }
		];
		expect(eventColor(base, members)).toBe('#000000');
		expect(eventColor({ ...base, calendarMemberId: 'b' }, members)).toBe('#00bb00');
		expect(eventColor({ ...base, memberIds: ['a'], calendarMemberId: 'b' }, members)).toBe(
			'#aa0000'
		);
	});

	it('Gruppierung', () => {
		const map = groupByDay([base], weekDays('2026-12-23'), TZ);
		expect(map.get('2026-12-21')).toHaveLength(1);
		expect(map.get('2026-12-22')).toHaveLength(0);
	});

	it('Monatsraster und -wechsel', () => {
		const grid = monthGrid('2026-12-15');
		expect(grid[0][0]).toBe('2026-11-30');
		expect(grid.at(-1)!.at(-1)).toBe('2027-01-03');
		expect(grid).toHaveLength(5);
		expect(shiftMonth('2026-12-20', 1)).toBe('2027-01-01');
		expect(shiftMonth('2026-01-20', -1)).toBe('2025-12-01');
	});

	it('Tagesbeschriftung', () => {
		expect(dayLabel('2026-12-20', '2026-12-20')).toBe('Heute, Sonntag, 20. Dezember');
		expect(dayLabel('2026-12-21', '2026-12-20')).toBe('Morgen, Montag, 21. Dezember');
	});
});
