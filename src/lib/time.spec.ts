import { describe, expect, it } from 'vitest';
import {
	endOfLocalDay,
	greetingFor,
	hourIn,
	isNightHour,
	localDate,
	localTime,
	startOfLocalDay,
	tzOffsetMs,
	zonedToUtc
} from './time';

describe('Zeit-Helfer', () => {
	it('berechnet die Stunde in der Zeitzone der Familie', () => {
		const date = new Date('2026-07-01T10:30:00Z');
		expect(hourIn(date, 'Europe/Berlin')).toBe(12);
		expect(hourIn(date, 'America/New_York')).toBe(6);
	});

	it('wählt die passende Begrüßung', () => {
		expect(greetingFor(7)).toBe('Guten Morgen');
		expect(greetingFor(13)).toBe('Hallo');
		expect(greetingFor(19)).toBe('Guten Abend');
		expect(greetingFor(23)).toBe('Gute Nacht');
	});
});

describe('Zeitzonen', () => {
	it('berechnet Versatz und lokales Datum', () => {
		expect(tzOffsetMs(new Date('2026-01-15T12:00:00Z'), 'Europe/Berlin')).toBe(3600_000);
		expect(tzOffsetMs(new Date('2026-07-15T12:00:00Z'), 'Europe/Berlin')).toBe(7200_000);
		expect(localDate(new Date('2026-12-20T23:30:00Z'), 'Europe/Berlin')).toBe('2026-12-21');
	});

	it('findet das Ende des lokalen Tages', () => {
		expect(endOfLocalDay(new Date('2026-12-20T10:00:00Z'), 'Europe/Berlin').toISOString()).toBe(
			'2026-12-20T23:00:00.000Z'
		);
		// Abends nach 23 Uhr UTC ist in Berlin schon der nächste Tag
		expect(endOfLocalDay(new Date('2026-12-20T23:30:00Z'), 'Europe/Berlin').toISOString()).toBe(
			'2026-12-21T23:00:00.000Z'
		);
		// Tag der Zeitumstellung (29.03.2026: 02:00 → 03:00)
		expect(endOfLocalDay(new Date('2026-03-29T08:00:00Z'), 'Europe/Berlin').toISOString()).toBe(
			'2026-03-29T22:00:00.000Z'
		);
		expect(endOfLocalDay(new Date('2026-06-01T12:00:00Z'), 'America/New_York').toISOString()).toBe(
			'2026-06-02T04:00:00.000Z'
		);
	});
});

describe('zonedToUtc / localTime', () => {
	it('rechnet Berliner Zeit im Winter und Sommer um', () => {
		expect(zonedToUtc('2026-12-20', '18:30', 'Europe/Berlin').toISOString()).toBe(
			'2026-12-20T17:30:00.000Z'
		);
		expect(zonedToUtc('2026-07-01', '08:00', 'Europe/Berlin').toISOString()).toBe(
			'2026-07-01T06:00:00.000Z'
		);
	});

	it('überlebt die Zeitumstellung', () => {
		// 29.03.2026: 02:00 → 03:00
		expect(zonedToUtc('2026-03-29', '03:30', 'Europe/Berlin').toISOString()).toBe(
			'2026-03-29T01:30:00.000Z'
		);
		expect(zonedToUtc('2026-03-29', '01:30', 'Europe/Berlin').toISOString()).toBe(
			'2026-03-29T00:30:00.000Z'
		);
		expect(startOfLocalDay('2026-10-25', 'Europe/Berlin').toISOString()).toBe(
			'2026-10-24T22:00:00.000Z'
		);
	});

	it('Rundreise', () => {
		const d = zonedToUtc('2026-12-24', '07:05', 'America/New_York');
		expect(localTime(d, 'America/New_York')).toBe('07:05');
		expect(localDate(d, 'America/New_York')).toBe('2026-12-24');
	});
});

describe('isNightHour', () => {
	it('dunkelt von 22 bis 6 Uhr ab', () => {
		expect([21, 22, 23, 0, 5, 6].map((h) => isNightHour(h))).toEqual([
			false,
			true,
			true,
			true,
			true,
			false
		]);
	});

	it('nimmt eigene Zeiten, auch ohne Mitternacht dazwischen', () => {
		expect([20, 21, 23, 0, 7, 8].map((h) => isNightHour(h, 21, 7))).toEqual([
			false,
			true,
			true,
			true,
			false,
			false
		]);
		expect([12, 13, 14, 15].map((h) => isNightHour(h, 13, 15))).toEqual([false, true, true, false]);
		expect([0, 12, 22].map((h) => isNightHour(h, 22, 22))).toEqual([false, false, false]);
	});
});
