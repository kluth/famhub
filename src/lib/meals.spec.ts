import { describe, expect, it } from 'vitest';
import {
	currentSlot,
	eatersOn,
	guessMealIcon,
	nextMeal,
	parseIngredients,
	planWeek
} from './meals';

describe('guessMealIcon', () => {
	it('erkennt typische Gerichte', () => {
		expect(guessMealIcon('Spaghetti Bolognese')).toBe('🍝');
		expect(guessMealIcon('Nudelsuppe')).toBe('🍜');
		expect(guessMealIcon('Kürbissuppe')).toBe('🍲');
		expect(guessMealIcon('Pizza Margherita')).toBe('🍕');
		expect(guessMealIcon('Fischstäbchen mit Kartoffelpüree')).toBe('🐟');
		expect(guessMealIcon('Rührei')).toBe('🍳');
		expect(guessMealIcon('Milchreis')).toBe('🍚');
		expect(guessMealIcon('Abendbrot')).toBe('🥪');
	});

	it('nimmt sonst den Teller', () => {
		expect(guessMealIcon('Reste')).toBe('🍽️');
		expect(guessMealIcon('Bei Oma')).toBe('🍽️');
	});
});

describe('parseIngredients', () => {
	it('liest eine Zutat je Zeile und entfernt Aufzählungen und Doppelte', () => {
		expect(
			parseIngredients(
				'- 500 g Hackfleisch\n• Spaghetti\n\n1. Tomaten\n  spaghetti \n1,5 kg Kartoffeln'
			)
		).toEqual(['500 g Hackfleisch', 'Spaghetti', 'Tomaten', '1,5 kg Kartoffeln']);
	});
});

describe('planWeek', () => {
	it('liefert Montag bis Sonntag', () => {
		const week = planWeek('2026-12-20'); // Sonntag
		expect(week[0]).toBe('2026-12-14');
		expect(week[6]).toBe('2026-12-20');
		expect(week).toHaveLength(7);
	});
});

describe('currentSlot', () => {
	it('mittags bis 14 Uhr, danach abends', () => {
		expect(currentSlot(9)).toBe('lunch');
		expect(currentSlot(13)).toBe('lunch');
		expect(currentSlot(14)).toBe('dinner');
	});
});

describe('nextMeal', () => {
	const lunch = { slot: 'lunch' as const, title: 'Nudeln' };
	const dinner = { slot: 'dinner' as const, title: 'Brot' };
	it('mittags das Mittagessen, sonst das Abendessen', () => {
		expect(nextMeal([lunch, dinner], 'lunch')).toBe(lunch);
		expect(nextMeal([dinner], 'lunch')).toBe(dinner);
		expect(nextMeal([lunch, dinner], 'dinner')).toBe(dinner);
		expect(nextMeal([lunch], 'dinner')).toBeNull();
	});
});

describe('Esser je Tag (P16)', () => {
	const away = [
		{ memberId: 'mama', fromDay: '2027-03-01', toDay: '2027-03-03', reason: 'away' },
		{ memberId: 'lina', fromDay: '2027-03-02', toDay: '2027-03-02', reason: 'sick' },
		{ memberId: 'ben', fromDay: '2027-03-03', toDay: '2027-03-04', reason: 'vacation' }
	];
	const all = ['mama', 'papa', 'lina', 'ben'];

	it('Unterwegs und Urlaub essen nicht mit, krank zu Hause schon', () => {
		expect(eatersOn(all, away, '2027-02-28')).toBe(4);
		expect(eatersOn(all, away, '2027-03-01')).toBe(3);
		expect(eatersOn(all, away, '2027-03-02')).toBe(3);
		expect(eatersOn(all, away, '2027-03-03')).toBe(2);
		expect(eatersOn(all, away, '2027-03-04')).toBe(3);
		expect(eatersOn(all, away, '2027-03-05')).toBe(4);
	});
});
