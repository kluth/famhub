import { describe, expect, it } from 'vitest';
import { greetingFor, hourIn } from './time';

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
