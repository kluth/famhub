import { describe, expect, it } from 'vitest';
import { brightnessFor, dayPhase, inNight } from './daypart';

const base = { nightStart: 22, nightEnd: 6, bedtimes: ['19:30', '20:30'] };

describe('dayPhase', () => {
	it('tagsüber: normal', () => {
		expect(dayPhase({ ...base, now: '10:00' })).toEqual({ phase: 'day', late: false });
		expect(dayPhase({ ...base, now: '16:29' })).toEqual({ phase: 'day', late: false });
	});

	it('abends ab 3 Stunden vor der frühesten Schlafenszeit', () => {
		expect(dayPhase({ ...base, now: '16:30' })).toEqual({ phase: 'evening', late: false });
		expect(dayPhase({ ...base, now: '18:29' })).toEqual({ phase: 'evening', late: false });
		expect(dayPhase({ ...base, now: '18:30' })).toEqual({ phase: 'evening', late: true });
		expect(dayPhase({ ...base, now: '21:59' })).toEqual({ phase: 'evening', late: true });
	});

	it('ohne Schlafenszeiten: 3 Stunden vor der Nachtruhe', () => {
		expect(dayPhase({ ...base, bedtimes: [], now: '18:59' }).phase).toBe('day');
		expect(dayPhase({ ...base, bedtimes: [], now: '19:00' }).phase).toBe('evening');
		expect(dayPhase({ ...base, bedtimes: ['kaputt'], now: '19:00' }).phase).toBe('evening');
	});

	it('ohne Nachtruhe und Schlafenszeiten: nie Abend oder Nacht', () => {
		const none = { nightStart: 0, nightEnd: 0, bedtimes: [] };
		expect(dayPhase({ ...none, now: '23:30' }).phase).toBe('day');
		expect(dayPhase({ ...none, now: '03:00' }).phase).toBe('day');
	});

	it('nachts in der Nachtruhe, auch über Mitternacht', () => {
		expect(dayPhase({ ...base, now: '22:00' }).phase).toBe('night');
		expect(dayPhase({ ...base, now: '03:00' }).phase).toBe('night');
		expect(dayPhase({ ...base, now: '06:00' }).phase).toBe('day');
	});

	it('morgens bleibt es Nacht, solange eine Ampel noch rot oder gelb ist', () => {
		expect(dayPhase({ ...base, now: '06:20', ampelWaiting: true }).phase).toBe('night');
		expect(dayPhase({ ...base, now: '06:20', ampelWaiting: false }).phase).toBe('day');
		// nachmittags zeigt die Ampel schon die Zeit von morgen – das ist noch keine Nacht
		expect(dayPhase({ ...base, now: '14:00', ampelWaiting: true }).phase).toBe('day');
	});
});

describe('dayPhase mit früher Abendroutine', () => {
	it('macht den Nachmittag zum Abend, aber nie die Nacht oder den Vormittag', () => {
		const base = { nightStart: 22, nightEnd: 6, bedtimes: ['19:30'] };
		expect(dayPhase({ ...base, now: '15:00' }).phase).toBe('day');
		expect(dayPhase({ ...base, now: '15:00', eveningEarly: true })).toEqual({
			phase: 'evening',
			late: false
		});
		expect(dayPhase({ ...base, now: '10:00', eveningEarly: true }).phase).toBe('day');
		expect(dayPhase({ ...base, now: '23:00', eveningEarly: true }).phase).toBe('night');
	});
});

describe('inNight', () => {
	it('gleiche Stunden: keine Nachtruhe', () => expect(inNight(23, 5, 5)).toBe(false));
	it('innerhalb eines Tages', () => {
		expect(inNight(1, 0, 6)).toBe(true);
		expect(inNight(6, 0, 6)).toBe(false);
	});
});

describe('brightnessFor', () => {
	it('tagsüber unverändert, abends gedimmt, nachts fast aus', () => {
		expect(brightnessFor('day', false, 200, false)).toBe(200);
		expect(brightnessFor('evening', false, 200, false)).toBe(120);
		expect(brightnessFor('evening', true, 200, false)).toBe(70);
		expect(brightnessFor('night', true, 200, false)).toBe(40);
		expect(brightnessFor('night', true, 200, true)).toBe(6);
		expect(brightnessFor('night', true, 3, true)).toBe(3);
	});
});
