import { describe, expect, it } from 'vitest';
import { ideasForAge, monthName, monthReview } from './milestones.js';

describe('Meilensteine', () => {
	it('schlägt passende, noch offene Meilensteine vor', () => {
		const ideas = ideasForAge(5, ['fahrrad ohne stützräder']).map((i) => i.title);
		expect(ideas).not.toContain('Fahrrad ohne Stützräder');
		expect(ideas).toContain('Seepferdchen geschafft');
		expect(ideas).not.toContain('Erster Zahn');
		expect(ideasForAge(null, [], 2)).toHaveLength(2);
	});
	it('fasst den Monat in einem Satz zusammen', () => {
		expect(monthName('2026-12')).toBe('Dezember');
		expect(
			monthReview({
				name: 'Leo',
				month: '2026-12',
				chores: 12,
				points: 40,
				badges: ['Eine Woche am Stück'],
				milestones: ['Seepferdchen geschafft']
			})
		).toBe(
			'Leo im Dezember: Seepferdchen geschafft, Abzeichen „Eine Woche am Stück“, 12 Aufgaben erledigt und 40 Punkte gesammelt.'
		);
		expect(
			monthReview({
				name: 'Mia',
				month: '2026-03',
				chores: 1,
				points: 0,
				badges: [],
				milestones: []
			})
		).toBe('Mia im März: 1 Aufgabe erledigt.');
		expect(
			monthReview({
				name: 'Mia',
				month: '2026-03',
				chores: 0,
				points: 0,
				badges: [],
				milestones: []
			})
		).toContain('noch nichts');
	});
});
