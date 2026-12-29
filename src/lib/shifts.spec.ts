import { describe, expect, it } from 'vitest';
import {
	DEFAULT_TIMES,
	busyAt,
	eatsMeal,
	parsePattern,
	parseTimes,
	shiftConflicts,
	shiftOn,
	sleepLine,
	sleepingUntil,
	type ShiftPlan
} from './shifts';

const papa: ShiftPlan = {
	memberId: 'papa',
	pattern: 'FFSSNN--',
	anchorDay: '2027-03-01',
	times: DEFAULT_TIMES,
	sleepHours: 7
};

describe('Schichtdienst (P16)', () => {
	it('Muster lesen', () => {
		expect(parsePattern('FFSSNN--')).toBe('FFSSNN--');
		expect(parsePattern('f f s s n n x x')).toBe('FFSSNN--');
		expect(parsePattern('Früh, Früh, Spät, Nacht, frei, Tag')).toBe('FFSN-T');
		expect(parsePattern('F – F')).toBe('F-F');
		expect(parsePattern('Urlaub')).toBe(null);
		expect(parsePattern('')).toBe(null);
		expect(parsePattern('F'.repeat(57))).toBe(null);
	});

	it('rollierendes Muster, auch vor dem Starttag', () => {
		expect(shiftOn(papa, '2027-03-01')).toBe('F');
		expect(shiftOn(papa, '2027-03-03')).toBe('S');
		expect(shiftOn(papa, '2027-03-05')).toBe('N');
		expect(shiftOn(papa, '2027-03-07')).toBe(null);
		expect(shiftOn(papa, '2027-03-09')).toBe('F');
		expect(shiftOn(papa, '2027-02-28')).toBe(null);
		expect(shiftOn(papa, '2027-02-26')).toBe('N');
		expect(shiftOn({ pattern: '', anchorDay: '2027-03-01' }, '2027-03-01')).toBe(null);
	});

	it('Arbeit, Tagschlaf nach dem Nachtdienst', () => {
		expect(busyAt(papa, '2027-03-01', '07:30')).toBe('work');
		expect(busyAt(papa, '2027-03-01', '14:00')).toBe(null);
		expect(busyAt(papa, '2027-03-03', '16:00')).toBe('work');
		// Nachtdienst 5.→6. März, danach schläft er bis 13 Uhr
		expect(busyAt(papa, '2027-03-05', '23:00')).toBe('work');
		expect(busyAt(papa, '2027-03-06', '05:59')).toBe('work');
		expect(busyAt(papa, '2027-03-07', '07:30')).toBe('sleep');
		expect(sleepingUntil(papa, '2027-03-07', '09:00')).toBe('13:00');
		expect(sleepingUntil(papa, '2027-03-07', '13:00')).toBe(null);
		expect(sleepingUntil(papa, '2027-03-01', '09:00')).toBe(null);
		expect(busyAt({ ...papa, sleepHours: 0 }, '2027-03-07', '07:30')).toBe(null);
	});

	it('wer mitisst', () => {
		expect(eatsMeal(papa, '2027-03-01', 'lunch')).toBe(false);
		expect(eatsMeal(papa, '2027-03-01', 'dinner')).toBe(true);
		expect(eatsMeal(papa, '2027-03-03', 'dinner')).toBe(false);
		expect(eatsMeal(papa, '2027-03-07', 'lunch')).toBe(false);
		expect(eatsMeal(undefined, '2027-03-07', 'lunch')).toBe(true);
		expect(eatsMeal(papa, '2027-03-07', 'snack')).toBe(true);
	});

	it('Konflikte beim Bringen und Abholen mit Vorschlag', () => {
		const entries = [
			{
				memberId: 'lina',
				day: '2027-03-01',
				kind: 'bring' as const,
				time: '',
				escortId: 'papa',
				status: 'planned'
			},
			{
				memberId: 'lina',
				day: '2027-03-01',
				kind: 'pick' as const,
				time: '16:00',
				escortId: 'papa',
				status: 'planned'
			},
			{
				memberId: 'lina',
				day: '2027-03-07',
				kind: 'bring' as const,
				time: '07:45',
				escortId: 'papa',
				status: 'taken'
			},
			{
				memberId: 'lina',
				day: '2027-03-03',
				kind: 'pick' as const,
				time: '16:00',
				escortId: 'papa',
				status: 'off'
			},
			{
				memberId: 'lina',
				day: '2027-03-03',
				kind: 'bring' as const,
				time: '07:30',
				escortId: 'mama',
				status: 'planned'
			}
		];
		const list = shiftConflicts(
			entries,
			[papa],
			['papa', 'mama'],
			(id, day) => id === 'mama' && day === '2027-03-07'
		);
		expect(list).toEqual([
			{ ...entries[0], time: '07:30', why: 'work', code: 'F', suggestion: 'mama' },
			{ ...entries[2], why: 'sleep', code: 'N', suggestion: null }
		]);
	});

	it('Zeiten und Satz', () => {
		const t = parseTimes((n) => ({ Ffrom: '05:30', Fto: '13:30', Sfrom: 'kaputt' })[n] ?? '');
		expect(t.F).toEqual({ from: '05:30', to: '13:30' });
		expect(t.S).toEqual(DEFAULT_TIMES.S);
		expect(sleepLine(['Papa'], '13:00')).toBe('Papa schläft bis 13:00 – bitte leise');
		expect(sleepLine(['Papa', 'Mama'], '13:00')).toBe(
			'Papa und Mama schlafen bis 13:00 – bitte leise'
		);
	});
});
