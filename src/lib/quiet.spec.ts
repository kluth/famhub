import { describe, expect, it } from 'vitest';
import { QUIET_PINGS, isQuietPing, quietActive, quietEnd, quietLine } from './quiet';

const TZ = 'Europe/Berlin';
// 29.12.2026, 09:00 in Berlin (UTC+1)
const now = new Date('2026-12-29T08:00:00Z');
const berlin = (d: Date | null) =>
	d && new Intl.DateTimeFormat('de-DE', { timeZone: TZ, timeStyle: 'short' }).format(d);

describe('quietEnd', () => {
	it('bis zu einer Uhrzeit heute', () => {
		expect(berlin(quietEnd(now, TZ, { time: '10:00' }))).toBe('10:00');
		expect(berlin(quietEnd(now, TZ, { time: '16:59' }))).toBe('16:59');
	});
	it('vorbei, zu weit weg oder kaputt → null', () => {
		expect(quietEnd(now, TZ, { time: '08:30' })).toBeNull();
		expect(quietEnd(now, TZ, { time: '09:00' })).toBeNull();
		expect(quietEnd(now, TZ, { time: '17:01' })).toBeNull();
		expect(quietEnd(now, TZ, { time: '25:00' })).toBeNull();
		expect(quietEnd(now, TZ, { time: '10' })).toBeNull();
	});
	it('Dauer: kleine Zahlen sind Stunden, große Minuten, ohne Angabe eine Stunde', () => {
		expect(berlin(quietEnd(now, TZ, {}))).toBe('10:00');
		expect(berlin(quietEnd(now, TZ, { amount: 2 }))).toBe('11:00');
		expect(berlin(quietEnd(now, TZ, { amount: 8 }))).toBe('17:00');
		expect(berlin(quietEnd(now, TZ, { amount: 45 }))).toBe('09:45');
		expect(berlin(quietEnd(now, TZ, { amount: 480 }))).toBe('17:00');
		expect(quietEnd(now, TZ, { amount: 481 })).toBeNull();
		expect(quietEnd(now, TZ, { amount: 0 })).toBeNull();
		expect(quietEnd(now, TZ, { amount: -5 })).toBeNull();
		expect(quietEnd(now, TZ, { amount: Number.NaN })).toBeNull();
	});
});

describe('quietActive und quietLine', () => {
	const later = new Date('2026-12-29T09:00:00Z');
	it('nur solange die Zeit nicht vorbei ist', () => {
		const nameOf = (id: string) => (id === 'm' ? 'Mama' : null);
		expect(quietActive({ quietUntil: later, quietMemberId: 'm' }, now, TZ, nameOf)).toEqual({
			memberId: 'm',
			name: 'Mama',
			until: '10:00'
		});
		expect(quietActive({ quietUntil: later, quietMemberId: 'm' }, later, TZ, nameOf)).toBeNull();
		expect(quietActive({ quietUntil: null, quietMemberId: null }, now, TZ, nameOf)).toBeNull();
		expect(quietActive({ quietUntil: later, quietMemberId: null }, now, TZ, nameOf)).toEqual({
			memberId: null,
			name: null,
			until: '10:00'
		});
	});
	it('Text mit und ohne Person', () => {
		expect(quietLine({ name: 'Mama', until: '10:00' })).toBe(
			'Mama telefoniert bis 10:00 – bitte leise'
		);
		expect(quietLine({ name: null, until: '10:00' })).toBe('Leise bitte bis 10:00');
	});
	it('stille Nachrichten', () => {
		expect(Object.keys(QUIET_PINGS)).toEqual(['question', 'done', 'hungry', 'urgent']);
		expect(isQuietPing('urgent')).toBe(true);
		expect(isQuietPing('toString')).toBe(false);
		expect(isQuietPing(3)).toBe(false);
	});
});
