import { describe, expect, it } from 'vitest';
import {
	afterBedtime,
	eveningOf,
	mediaBalance,
	mediaSteps,
	minutesText,
	minutesWords,
	readable
} from './kids';

const addDays = (d: string, n: number) => {
	const x = new Date(`${d}T12:00:00Z`);
	x.setUTCDate(x.getUTCDate() + n);
	return x.toISOString().slice(0, 10);
};

describe('Vorlesen', () => {
	it('ohne Emojis und Leerzeichen-Salat', () => {
		expect(readable('🪥  Zähne putzen ✅')).toBe('Zähne putzen');
		expect(readable('👨‍👩‍👧 Familie')).toBe('Familie');
	});
	it('kürzt lange Texte an einer Wortgrenze', () => {
		const long = 'Wort '.repeat(60);
		const out = readable(long, 40);
		expect(out.length).toBeLessThanOrEqual(42);
		expect(out.endsWith(' …')).toBe(true);
	});
});

describe('Sprachruhe', () => {
	it('ab der Schlafenszeit bis 5 Uhr', () => {
		expect(afterBedtime('19:30', '19:29')).toBe(false);
		expect(afterBedtime('19:30', '19:30')).toBe(true);
		expect(afterBedtime('19:30', '23:59')).toBe(true);
		expect(afterBedtime('19:30', '03:00')).toBe(true);
		expect(afterBedtime('19:30', '06:00')).toBe(false);
		expect(afterBedtime(null, '23:00')).toBe(false);
	});
	it('die Nacht zählt zum Vorabend', () => {
		expect(eveningOf('2026-12-30', '01:00', addDays)).toBe('2026-12-29');
		expect(eveningOf('2026-12-30', '20:00', addDays)).toBe('2026-12-30');
	});
});

describe('Medienzeit', () => {
	it('Wochenstand und Sanduhr-Schritte', () => {
		expect(mediaBalance(120, [{ minutes: -30 }, { minutes: 15 }])).toBe(105);
		expect(mediaSteps(25)).toEqual([10, 15, 20]);
		expect(mediaSteps(5)).toEqual([]);
	});
	it('Text und Sprache', () => {
		expect(minutesText(45)).toBe('45 Min.');
		expect(minutesText(75)).toBe('1 Std. 15 Min.');
		expect(minutesText(120)).toBe('2 Std.');
		expect(minutesWords(75)).toBe('eine Stunde und 15 Minuten');
		expect(minutesWords(1)).toBe('eine Minute');
		expect(minutesWords(120)).toBe('2 Stunden');
	});
});
