import { describe, expect, it } from 'vitest';
import {
	ageWindow,
	giftHistory,
	photosTitle,
	receivedLabel,
	sceneSpeech,
	sceneTitle,
	thanksChoreTitle,
	thanksList
} from './birthday';

const gift = (title: string, from: string | null, at: string | null, thanked = false) => ({
	title,
	receivedFrom: from,
	receivedAt: at ? new Date(at) : null,
	thankedAt: thanked ? new Date(at!) : null
});

describe('Geburtstag', () => {
	it('kennt das Lebensjahr, auch über Schaltjahr und Jahreswechsel', () => {
		expect(ageWindow('2017-12-29', 8)).toEqual(['2025-12-29', '2026-12-28']);
		expect(ageWindow('2016-03-01', 0)).toEqual(['2016-03-01', '2017-02-28']);
		expect(ageWindow('2015-01-01', 3)).toEqual(['2018-01-01', '2018-12-31']);
	});

	it('beschriftet Szene und Fotos', () => {
		expect(sceneTitle('Ben', 9)).toBe('Ben wird heute 9!');
		expect(sceneTitle('Oma', null)).toBe('Oma hat heute Geburtstag!');
		expect(photosTitle(8, true, 'Ben')).toBe('So warst du mit 8');
		expect(photosTitle(8, false, 'Ben')).toBe('So war Ben mit 8');
		expect(photosTitle(0, true, 'Ben')).toBe('Dein erstes Jahr');
		expect(photosTitle(0, false, 'Ben')).toBe('Bens erstes Jahr');
	});

	it('sagt Glückwünsche an', () => {
		expect(sceneSpeech([])).toBe('Heute hat niemand Geburtstag.');
		expect(sceneSpeech([{ name: 'Ben', age: 9, greetings: 2 }])).toBe(
			'Alles Gute zum 9. Geburtstag, Ben! 2 Glückwünsche warten auf dich.'
		);
		expect(sceneSpeech([{ name: 'Lia', age: null, greetings: 1 }])).toBe(
			'Alles Gute zum Geburtstag, Lia! Ein Glückwunsch wartet auf dich.'
		);
		expect(sceneSpeech([{ name: 'Lia', age: 4, greetings: 0 }])).toBe(
			'Alles Gute zum 4. Geburtstag, Lia!'
		);
	});

	it('ordnet Geschenke nach Jahr und sammelt den Dank je Schenker', () => {
		const list = [
			gift('Lego', 'Oma Hilde', '2026-12-29T10:00:00Z'),
			gift('Buch', 'oma hilde', '2026-12-29T11:00:00Z'),
			gift('Ball', 'Tante Ute', '2025-12-29T10:00:00Z', true),
			gift('Puzzle', null, '2026-12-29T12:00:00Z'),
			gift('Fahrrad', null, null)
		];
		const years = giftHistory(list, (d) => d.getUTCFullYear());
		expect(years.map((y) => [y.year, y.gifts.map((g) => g.title)])).toEqual([
			[2026, ['Puzzle', 'Buch', 'Lego']],
			[2025, ['Ball']]
		]);
		const thanks = thanksList(list);
		expect(thanks).toEqual([
			{ from: 'Oma Hilde', gifts: ['Lego', 'Buch'] },
			{ from: 'Unbekannt', gifts: ['Puzzle'] }
		]);
		expect(thanksChoreTitle(thanks)).toBe(
			'Danke sagen: Oma Hilde (Lego, Buch), Unbekannt (Puzzle)'
		);
		const long = thanksChoreTitle(thanks, 20);
		expect(long).toHaveLength(20);
		expect(long.endsWith('…')).toBe(true);
	});

	it('beschriftet bekommene Wünsche', () => {
		expect(receivedLabel('Oma Hilde ')).toBe('bekommen ✓ von Oma Hilde');
		expect(receivedLabel(null)).toBe('bekommen ✓');
	});
});

describe('Ständchen', () => {
	it('kennt die Töne und die Länge', async () => {
		const { frequency, melodySeconds, MELODY } = await import('./standchen');
		expect(frequency('A4')).toBe(440);
		expect(frequency('C5')).toBeCloseTo(523.25, 1);
		expect(frequency('G4')).toBeCloseTo(392, 0);
		expect(() => frequency('H4')).toThrow();
		expect(MELODY).toHaveLength(25);
		expect(melodySeconds(120)).toBe(12.5);
	});
});
