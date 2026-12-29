import { describe, expect, it } from 'vitest';
import { ageOn, DEFAULT_IDEAS, ideaSay, outsideOk, pickIdea, type Idea } from './boredom.js';

const sunny = { code: 1, temperature: 18, isDay: true };

describe('Ideen-Glas', () => {
	it('draußen nur bei passendem Wetter und hell', () => {
		expect(outsideOk(sunny, 15)).toBe(true);
		expect(outsideOk(sunny, 19)).toBe(false);
		expect(outsideOk(sunny, 6)).toBe(false);
		expect(outsideOk({ ...sunny, code: 63 }, 15)).toBe(false);
		expect(outsideOk({ ...sunny, code: 95 }, 15)).toBe(false);
		expect(outsideOk({ ...sunny, temperature: 34 }, 15)).toBe(false);
		expect(outsideOk({ code: 73, temperature: -6, isDay: true }, 12)).toBe(true);
		expect(outsideOk({ code: 1, temperature: -6, isDay: true }, 12)).toBe(false);
		expect(outsideOk({ ...sunny, isDay: false }, 15)).toBe(false);
		expect(outsideOk(null, 15)).toBe(true);
	});
	it('Alter am Stichtag', () => {
		expect(ageOn('2018-06-01', '2026-05-31')).toBe(7);
		expect(ageOn('2018-06-01', '2026-06-01')).toBe(8);
		expect(ageOn(null, '2026-06-01')).toBeNull();
		expect(ageOn('kaputt', '2026-06-01')).toBeNull();
	});
	it('zieht passend und nicht dasselbe wie eben', () => {
		const ideas: Idea[] = [
			{ id: 'a', text: 'Drinnen', place: 'inside', minAge: 3 },
			{ id: 'b', text: 'Draußen', place: 'outside', minAge: 3 },
			{ id: 'c', text: 'Für Große', place: 'any', minAge: 10 }
		];
		const r0 = () => 0;
		expect(pickIdea(ideas, { outside: false, age: 5, recent: [], random: r0 })?.id).toBe('a');
		expect(pickIdea(ideas, { outside: false, age: 5, recent: ['a'], random: r0 })?.id).toBe('a');
		expect(pickIdea(ideas, { outside: true, age: 5, recent: ['a'], random: r0 })?.id).toBe('b');
		expect(pickIdea(ideas, { outside: false, age: 12, recent: ['a'], random: r0 })?.id).toBe('c');
		expect(pickIdea(ideas, { outside: false, age: null, recent: [], random: () => 0.99 })?.id).toBe(
			'c'
		);
		expect(pickIdea([], { outside: true, age: 5, recent: [] })).toBeNull();
	});
	it('Sätze', () => {
		expect(ideaSay(null, true)).toContain('Ideen-Glas');
		expect(ideaSay(DEFAULT_IDEAS[4], true)).toContain('Draußen ist es gerade gut');
		expect(ideaSay(DEFAULT_IDEAS[0], true)).not.toContain('Draußen');
	});
});
