import { describe, expect, it } from 'vitest';
import { deliveryText, isPicnicCountry, picnicCount } from './picnic.js';

describe('picnicCount', () => {
	it('nimmt reine Stückzahlen', () => {
		expect(picnicCount('2')).toBe(2);
		expect(picnicCount('3x')).toBe(3);
		expect(picnicCount('3 x')).toBe(3);
		expect(picnicCount('4 Stück')).toBe(4);
		expect(picnicCount('2 Packungen')).toBe(2);
		expect(picnicCount(' 6 Flaschen ')).toBe(6);
	});

	it('Packungsgrößen und Leeres zählen einfach', () => {
		expect(picnicCount('500 g')).toBe(1);
		expect(picnicCount('1,5 l')).toBe(1);
		expect(picnicCount('')).toBe(1);
		expect(picnicCount(null)).toBe(1);
		expect(picnicCount('0')).toBe(1);
	});

	it('begrenzt auf 20', () => {
		expect(picnicCount('99')).toBe(20);
	});
});

describe('deliveryText', () => {
	const tz = 'Europe/Berlin';
	it('heute, morgen oder mit Wochentag – in Ortszeit', () => {
		expect(
			deliveryText(
				new Date('2026-12-22T16:20:00Z'),
				new Date('2026-12-22T16:40:00Z'),
				tz,
				'2026-12-22'
			)
		).toBe('heute 17:20–17:40');
		expect(
			deliveryText(
				new Date('2026-12-23T08:00:00Z'),
				new Date('2026-12-23T09:00:00Z'),
				tz,
				'2026-12-22'
			)
		).toBe('morgen 09:00–10:00');
		expect(
			deliveryText(
				new Date('2026-12-28T16:20:00Z'),
				new Date('2026-12-28T16:40:00Z'),
				tz,
				'2026-12-22'
			)
		).toBe('Mo 28.12. 17:20–17:40');
	});
});

describe('Kleinkram', () => {
	it('Land', () => {
		expect(isPicnicCountry('DE')).toBe(true);
		expect(isPicnicCountry('FR')).toBe(false);
	});
});
