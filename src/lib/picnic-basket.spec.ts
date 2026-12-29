import { describe, expect, it } from 'vitest';
import {
	allergensFrom,
	allergyHits,
	allergyWarnings,
	basketAnswer,
	cutoffReminderDue,
	euro,
	minimumGap,
	whenText,
	type BasketView
} from './picnic-basket';

const TZ = 'Europe/Berlin';
// Dienstag, 29.12.2026, 18:00 Berlin
const NOW = new Date('2026-12-29T17:00:00Z');

const basket = (over: Partial<BasketView> = {}): BasketView => ({
	lines: [
		{ name: 'Vollmilch', quantity: 1, priceCents: 119, unavailable: false, warnings: [] },
		{ name: 'Bananen', quantity: 2, priceCents: 358, unavailable: false, warnings: [] }
	],
	totalCents: 477,
	minimumCents: 3500,
	cutOff: '2026-12-29T21:00:00Z',
	windowStart: '2026-12-30T16:00:00Z',
	...over
});

describe('Allergene aus den Hinweisen', () => {
	it('liest übliche Schreibweisen', () => {
		expect(allergensFrom('Nussallergie, schläft mit Licht')).toEqual(['Nüsse']);
		expect(allergensFrom('verträgt keine Laktose')).toEqual(['Milch']);
		expect(allergensFrom('Zöliakie')).toEqual(['Gluten']);
		expect(allergensFrom('Erdnüsse! Notfallset im Rucksack')).toEqual(['Erdnüsse']);
		expect(allergensFrom('Hühnerei und Sesam')).toEqual(['Ei', 'Sesam']);
	});
	it('ohne Hinweise nichts', () => {
		expect(allergensFrom(null)).toEqual([]);
		expect(allergensFrom('')).toEqual([]);
		expect(allergensFrom('geht um 19 Uhr ins Bett')).toEqual([]);
	});
});

describe('Treffer im Produktnamen', () => {
	it('erkennt Zutaten im Namen', () => {
		expect(allergyHits('Haselnuss-Schnitte', ['Nüsse'])).toEqual(['Nüsse']);
		expect(allergyHits('Bio Erdnussbutter crunchy', ['Erdnüsse', 'Milch'])).toEqual([
			'Erdnüsse',
			'Milch'
		]);
		expect(allergyHits('Vollkorn-Toast', ['Gluten'])).toEqual(['Gluten']);
		expect(allergyHits('Freilandeier 10 Stück', ['Ei'])).toEqual(['Ei']);
		expect(allergyHits('Feierabend-Bier', ['Ei'])).toEqual([]);
		expect(allergyHits('Bio Eier 6 Stück', ['Ei'])).toEqual(['Ei']);
	});
	it('Wortgrenzen verhindern falsche Treffer', () => {
		expect(allergyHits('Hirsebrei', ['Ei'])).toEqual([]);
		expect(allergyHits('Bananen', ['Nüsse', 'Milch', 'Gluten'])).toEqual([]);
	});
	it('Warnungen je Person', () => {
		const people = [
			{ name: 'Ben', allergens: ['Nüsse'] },
			{ name: 'Lina', allergens: ['Milch'] },
			{ name: 'Mama', allergens: [] }
		];
		expect(allergyWarnings('Nuss-Nougat-Creme mit Milch', people)).toEqual([
			'Ben: Nüsse',
			'Lina: Milch'
		]);
		expect(allergyWarnings('Äpfel', people)).toEqual([]);
	});
});

describe('Korb-Ansage', () => {
	it('Inhalt, Summe, Lücke zum Mindestbestellwert und Bestellschluss', () => {
		expect(basketAnswer(basket(), TZ, NOW)).toBe(
			'Im Picnic-Korb liegen 3 Sachen für 4,77 Euro: Vollmilch, 2× Bananen. Bis zum Mindestbestellwert fehlen noch 30,23 Euro. Bestellschluss ist heute um 22 Uhr.'
		);
	});
	it('leerer Korb', () => {
		expect(basketAnswer(basket({ lines: [], totalCents: 0 }), TZ, NOW)).toBe(
			'Der Picnic-Korb ist leer.'
		);
	});
	it('nicht lieferbar und Allergie-Warnung, kein Bestellschluss in der Vergangenheit', () => {
		const say = basketAnswer(
			basket({
				lines: [
					{
						name: 'Nusszopf',
						quantity: 1,
						priceCents: 299,
						unavailable: true,
						warnings: ['Ben: Nüsse']
					}
				],
				totalCents: 4000,
				cutOff: '2026-12-29T10:00:00Z'
			}),
			TZ,
			NOW
		);
		expect(say).toBe(
			'Im Picnic-Korb liegt eine Sache für 40,00 Euro: Nusszopf. Gerade nicht lieferbar: Nusszopf. Achtung, Nusszopf – Ben: Nüsse.'
		);
	});
	it('viele Sachen werden abgekürzt', () => {
		const lines = 'ABCDEFGH'.split('').map((n) => ({
			name: n,
			quantity: 1,
			priceCents: 100,
			unavailable: false,
			warnings: []
		}));
		expect(
			basketAnswer(basket({ lines, totalCents: 800, minimumCents: null, cutOff: null }), TZ, NOW)
		).toBe('Im Picnic-Korb liegen 8 Sachen für 8,00 Euro: A, B, C, D, E, F und 2 weitere.');
	});
	it('Euro, Lücke und Zeiten', () => {
		expect(euro(123456)).toBe('1.234,56');
		expect(minimumGap({ totalCents: 4000, minimumCents: 3500 })).toBe(0);
		expect(minimumGap({ totalCents: 100, minimumCents: null })).toBe(0);
		expect(whenText(new Date('2026-12-30T20:30:00Z'), TZ, NOW)).toBe('morgen um 21 Uhr 30');
		expect(whenText(new Date('2027-01-01T21:00:00Z'), TZ, NOW)).toBe('am Freitag um 22 Uhr');
	});
});

describe('Bestellschluss-Erinnerung', () => {
	it('am Abend vor dem Bestellschluss, nur mit vollem Korb', () => {
		expect(cutoffReminderDue(basket(), NOW)).toBe(true);
		expect(cutoffReminderDue(basket({ lines: [] }), NOW)).toBe(false);
		expect(cutoffReminderDue(basket({ cutOff: null }), NOW)).toBe(false);
	});
	it('nicht zu früh und nicht danach', () => {
		expect(cutoffReminderDue(basket(), new Date('2026-12-29T12:00:00Z'))).toBe(false);
		expect(cutoffReminderDue(basket(), new Date('2026-12-29T21:00:01Z'))).toBe(false);
		// Bestellschluss 01:00 nachts: am Vorabend um 22:30 erinnern
		expect(
			cutoffReminderDue(
				basket({ cutOff: '2026-12-30T00:00:00Z' }),
				new Date('2026-12-29T21:30:00Z')
			)
		).toBe(true);
	});
});
