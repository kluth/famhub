import { describe, expect, it } from 'vitest';
import {
	birthdayHint,
	birthdaysOn,
	eatersText,
	mealEaters,
	rateReply,
	rateTarget,
	tastes
} from './eaters';
import { suggestWeek, type SuggestDish } from './meal-suggest';

const people = [
	{ id: 'm', name: 'Mama', role: 'parent', birthday: '1985-03-02' },
	{ id: 'p', name: 'Papa', role: 'parent', birthday: null },
	{ id: 'b', name: 'Ben', role: 'child', birthday: '2016-12-30' },
	{ id: 'l', name: 'Lia', role: 'child', birthday: '2018-12-30' }
];

describe('Wer isst mit (P10)', () => {
	it('zählt Esser nach Abwesenheit, Mensa und Gästen', () => {
		const lunch = mealEaters({
			people,
			slot: 'lunch',
			absent: new Map([['p', 'away']]),
			mensa: ['b'],
			guests: 0
		});
		expect(lunch).toEqual({ count: 2, missing: ['Papa (unterwegs)', 'Ben (Mensa)'] });
		expect(eatersText(lunch, 0)).toBe('2 Personen · ohne Papa (unterwegs), Ben (Mensa)');
		// krank zu Hause: isst mit, auch mittags statt Mensa
		const sick = mealEaters({
			people,
			slot: 'lunch',
			absent: new Map([['b', 'sick']]),
			mensa: ['b'],
			guests: 2
		});
		expect(sick.count).toBe(6);
		expect(eatersText(sick, 2)).toBe('6 Personen · davon 2 Gäste');
		expect(
			mealEaters({ people, slot: 'dinner', absent: new Map(), mensa: ['b'], guests: 0 }).count
		).toBe(4);
	});
	it('findet Geburtstagskinder', () => {
		expect(birthdaysOn(people, '2026-12-30').map((p) => p.name)).toEqual(['Ben', 'Lia']);
		expect(birthdayHint(['Ben'])).toBe('Ben hat Geburtstag und darf sich das Essen aussuchen.');
		expect(birthdayHint(['Ben', 'Lia'])).toBe(
			'Ben und Lia haben Geburtstag und dürfen sich das Essen aussuchen.'
		);
		expect(birthdayHint([])).toBeNull();
	});
	it('merkt sich, was wem schmeckt (letzte Bewertung zählt)', () => {
		const names = new Map(people.map((p) => [p.id, p.name]));
		const taste = tastes(
			[
				{ dishId: 'd1', title: 'Spaghetti', memberId: 'b', rating: -1 },
				{ dishId: 'd1', title: 'Spaghetti', memberId: 'b', rating: 1 },
				{ dishId: null, title: 'spaghetti', memberId: 'l', rating: 1 },
				{ dishId: 'd2', title: 'Linsen', memberId: 'l', rating: -1 }
			],
			names
		);
		expect(taste({ id: 'd1', name: 'Spaghetti' }).likes).toEqual(['Ben', 'Lia']);
		expect(taste({ id: 'd2', name: 'Linsen' }).dislikes).toEqual(['Lia']);
		expect(taste({ id: 'd3', name: 'Pizza' }).likes).toEqual([]);
	});
	it('weiß, welche Mahlzeit gemeint ist', () => {
		expect(rateTarget(9)).toEqual({ dayOffset: -1, slots: ['dinner', 'lunch'] });
		expect(rateTarget(13).slots).toEqual(['lunch']);
		expect(rateTarget(19).slots).toEqual(['dinner', 'lunch']);
		expect(rateReply('Ben', 'Spaghetti', 1)).toBe(
			'Danke, Ben! Spaghetti merke ich mir als lecker.'
		);
		expect(rateReply('Ben', 'Linsen', -1)).toBe('Okay, Ben – Linsen schlage ich dir seltener vor.');
	});
	it('Vorschläge: Lieblingsessen und Geburtstagskind', () => {
		const dishes: SuggestDish[] = [
			{ id: 'd1', name: 'Spaghetti', icon: '🍝', ingredients: ['Nudeln'], minutes: null },
			{ id: 'd2', name: 'Linsen', icon: '🥣', ingredients: ['Linsen'], minutes: null },
			{ id: 'd3', name: 'Pizza', icon: '🍕', ingredients: ['Mehl'], minutes: null }
		];
		const names = new Map(people.map((p) => [p.id, p.name]));
		const taste = tastes(
			[
				{ dishId: 'd2', title: 'Linsen', memberId: 'b', rating: 1 },
				{ dishId: 'd1', title: 'Spaghetti', memberId: 'm', rating: 1 },
				{ dishId: 'd1', title: 'Spaghetti', memberId: 'p', rating: 1 }
			],
			names
		);
		const base = {
			dishes,
			history: [],
			planned: [],
			today: '2026-12-28',
			offerFor: () => null,
			pantry: [],
			random: () => 0,
			taste
		};
		const plain = suggestWeek({ ...base, slots: [{ date: '2026-12-29', slot: 'dinner' }] });
		expect(plain[0].name).toBe('Spaghetti');
		expect(plain[0].reasons).toContain('Mögen Mama und Papa');
		const bday = suggestWeek({
			...base,
			slots: [{ date: '2026-12-30', slot: 'dinner' }],
			birthdays: new Map([['2026-12-30', [{ id: 'b', name: 'Ben' }]]])
		});
		expect(bday[0].name).toBe('Linsen');
		expect(bday[0].reasons[0]).toBe('🎂 Geburtstag: Ben mag das');
	});
});
