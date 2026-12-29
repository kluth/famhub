import { describe, expect, it } from 'vitest';
import {
	coverage,
	deliveryDay,
	guestServings,
	holidayRush,
	rushText,
	shortDay,
	splitForRush
} from './delivery-plan.js';

describe('Lieferfenster und Feiertage', () => {
	it('kennt Liefertage', () => {
		expect(shortDay('2026-12-24')).toBe('Do 24.12.');
		expect(deliveryDay('2026-12-24', 'NW')).toBe(true);
		expect(deliveryDay('2026-12-25', 'NW')).toBe(false);
		expect(deliveryDay('2026-12-27', 'NW')).toBe(false); // Sonntag
		expect(deliveryDay('2027-01-06', 'BY')).toBe(false);
		expect(deliveryDay('2027-01-06', 'NW')).toBe(true);
	});

	it('warnt zehn Tage vor Weihnachten und fasst Sonntage mit', () => {
		const r = holidayRush('2026-12-16', 'NW');
		expect(r).toMatchObject({
			names: ['1. Weihnachtstag', '2. Weihnachtstag'],
			first: '2026-12-25',
			last: '2026-12-27',
			closedDays: 3,
			daysUntil: 9,
			lastBefore: '2026-12-24',
			firstAfter: '2026-12-28'
		});
		expect(rushText(r!)).toBe(
			'1. Weihnachtstag und 2. Weihnachtstag: Fr 25.12. bis So 27.12. liefert Picnic nicht (3 Tage). Letzte Lieferung vorher Do 24.12., die nächste erst Mo 28.12.'
		);
		expect(holidayRush('2026-12-10', 'NW')).toBeNull();
		// Über den Jahreswechsel
		expect(holidayRush('2026-12-29', 'NW')?.first).toBe('2027-01-01');
	});

	it('verteilt Frisches auf die späte Lieferung', () => {
		const s = splitForRush([
			{ name: 'Nudeln' },
			{ name: 'Vollmilch' },
			{ name: 'Äpfel' },
			{ name: 'Reis' }
		]);
		expect(s.early.map((i) => i.name)).toEqual(['Nudeln', 'Reis']);
		expect(s.late.map((i) => i.name)).toEqual(['Vollmilch', 'Äpfel']);
	});

	it('rechnet, ob das Essen reicht – mit Gästen', () => {
		expect(
			guestServings(
				[
					{ arrive: '2026-12-28', depart: '2026-12-30' },
					{ arrive: '2026-12-20', depart: '2026-12-29' }
				],
				'2026-12-29',
				'2027-01-02'
			)
		).toBe(1);
		const c = coverage({
			today: '2026-12-29',
			nextDelivery: '2027-01-02',
			people: 4,
			guestServings: 2,
			plannedDinners: 1
		});
		expect(c).toMatchObject({ days: 4, servings: 18, missingDays: 3 });
		expect(c?.text).toContain('Sa 2.1.');
		expect(c?.text).toContain('plus 2 Gäste-Portionen');
		expect(c?.text).toContain('für 3 Tage fehlt noch ein Plan');
		expect(
			coverage({
				today: '2026-12-29',
				nextDelivery: null,
				people: 4,
				guestServings: 0,
				plannedDinners: 0
			})
		).toBeNull();
	});
});
