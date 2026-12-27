import { describe, expect, it } from 'vitest';
import {
	isReviewTime,
	keepCutoff,
	keepLabel,
	memoryWorthyEvent,
	parsePhotoKeep,
	photoShown,
	yearSummary
} from './memories';

describe('Erinnerungen mit Feingefühl', () => {
	it('keine Serien, keine Arzt- oder Trauertermine', () => {
		expect(memoryWorthyEvent({ title: 'Ausflug in den Zoo', recurring: false })).toBe(true);
		expect(memoryWorthyEvent({ title: 'Turnen', recurring: true })).toBe(false);
		expect(memoryWorthyEvent({ title: 'Kinderarzt U9', recurring: false })).toBe(false);
		expect(memoryWorthyEvent({ title: 'Beerdigung Oma', recurring: false })).toBe(false);
		expect(memoryWorthyEvent({ title: 'Zahnärztin', recurring: false })).toBe(false);
		expect(memoryWorthyEvent({ title: 'Opa besuchen', recurring: false })).toBe(true);
	});
	it('ausgeblendet oder mit Veto: nicht zeigen', () => {
		expect(photoShown({ hidden: false, veto: [] })).toBe(true);
		expect(photoShown({ hidden: true, veto: [] })).toBe(false);
		expect(photoShown({ hidden: false, veto: ['lina'] })).toBe(false);
	});
});

describe('Aufbewahrung', () => {
	it('liest nur erlaubte Werte', () => {
		expect(parsePhotoKeep('')).toBeNull();
		expect(parsePhotoKeep('24')).toBe(24);
		expect(parsePhotoKeep('7')).toBeUndefined();
		expect(keepLabel(null)).toBe('für immer');
		expect(keepLabel(12)).toBe('1 Jahr');
		expect(keepLabel(36)).toBe('3 Jahre');
	});
	it('rechnet die Grenze in Monaten', () => {
		expect(keepCutoff(new Date('2026-12-27T10:00:00Z'), 24).toISOString()).toBe(
			'2024-12-27T10:00:00.000Z'
		);
	});
});

describe('Jahresrückblick', () => {
	it('fasst zusammen', () => {
		expect(
			yearSummary(2026, {
				events: 120,
				choresDone: 800,
				points: [{ name: 'Lina', points: 420 }],
				meals: 300,
				topDishes: [{ title: 'Spaghetti', times: 31 }],
				photos: 250,
				outings: 9,
				moments: []
			})
		).toEqual([
			'120 Termine im Kalender.',
			'800 Aufgaben erledigt.',
			'Die meisten Punkte: Lina mit 420.',
			'Am liebsten gegessen: Spaghetti (31×).',
			'9 Ausflüge gemacht.',
			'250 Fotos gesammelt.'
		]);
		expect(
			yearSummary(2027, {
				events: 0,
				choresDone: 0,
				points: [],
				meals: 0,
				topDishes: [],
				photos: 0,
				outings: 0,
				moments: []
			})
		).toEqual(['Für 2027 ist noch nichts gesammelt.']);
	});
	it('Silvester ab 17 Uhr', () => {
		expect(isReviewTime('2026-12-31', 17)).toBe(true);
		expect(isReviewTime('2026-12-31', 16)).toBe(false);
		expect(isReviewTime('2026-12-30', 20)).toBe(false);
	});
});
