import { describe, expect, it } from 'vitest';
import { practicedMinutes, practicing, startText, stopText, weekText } from './practice';

const at = (min: number) => new Date(Date.UTC(2027, 0, 4, 15, min));

describe('Übe-Modus (P21c)', () => {
	it('hört während des Übens weg', () => {
		expect(practicing(null, null, at(0))).toBe(false);
		expect(practicing(at(0), null, at(30))).toBe(true);
		expect(practicing(at(0), null, at(95))).toBe(false); // ohne Plan 90 Minuten
		expect(practicing(at(0), 20, at(30))).toBe(true); // 20 + 15 Minuten
		expect(practicing(at(0), 20, at(40))).toBe(false);
		expect(practicing(at(0), 5, at(14))).toBe(true); // mindestens 15
	});
	it('zählt die Minuten', () => {
		expect(practicedMinutes(at(0), at(20))).toBe(20);
		expect(practicedMinutes(at(0), at(0))).toBe(1);
		expect(practicedMinutes(new Date(Date.UTC(2027, 0, 4, 10)), at(0))).toBe(120);
	});
	it('spricht freundlich', () => {
		expect(startText('Ben', 'Klavier', 20, 'Tonleiter G-Dur langsam')).toBe(
			'Viel Spaß beim Klavier, Ben! Der Timer läuft 20 Minuten. Denk dran: Tonleiter G-Dur langsam Ich höre jetzt weg – sag „fertig mit üben“, wenn du fertig bist.'
		);
		expect(startText('Ben', null, null, null)).toBe(
			'Viel Spaß beim Üben, Ben! Ich höre jetzt weg – sag „fertig mit üben“, wenn du fertig bist.'
		);
		expect(stopText(20, 65, 90)).toBe(
			'20 Minuten geübt – diese Woche 65 von 90 Minuten. Noch 25 bis zum Ziel.'
		);
		expect(stopText(1, 90, 90)).toBe(
			'1 Minute geübt – Wochenziel geschafft: 90 von 90 Minuten! 🎉'
		);
		expect(stopText(10, 10, 0)).toBe('10 Minuten geübt – diese Woche zusammen 10 Minuten. Super!');
		expect(weekText('Ben', 0, 90)).toBe('Ben hat diese Woche noch nicht geübt.');
		expect(weekText('Ben', 30, 90)).toBe('Ben hat diese Woche 30 von 90 Minuten geübt.');
		expect(weekText('Ben', 30, 0)).toBe('Ben hat diese Woche 30 Minuten geübt.');
	});
});
