import { describe, expect, it } from 'vitest';
import { armAngles, FIGURE_IDS, FIGURES, figureById, HOST, revealMood } from './party-figures';
import { AVATARS } from './spieleabend';

describe('Spieleabend-Figuren', () => {
	it('hat zwölf eigene Figuren mit eindeutigen Ids und Namen', () => {
		expect(FIGURES).toHaveLength(12);
		expect(new Set(FIGURE_IDS).size).toBe(12);
		expect(new Set(FIGURES.map((f) => f.name)).size).toBe(12);
		expect(AVATARS).toEqual(FIGURE_IDS);
		expect(FIGURE_IDS).not.toContain(HOST.id);
	});

	it('findet Figuren und fällt auf die erste zurück', () => {
		expect(figureById('robo').name).toBe('Robo Bit');
		expect(figureById('host')).toBe(HOST);
		expect(figureById('🦊')).toBe(FIGURES[0]);
		expect(figureById(undefined)).toBe(FIGURES[0]);
	});

	it('zeigt bei der Auflösung die passende Stimmung', () => {
		expect(revealMood({ gained: 300, answered: true, drawer: false })).toBe('cheer');
		expect(revealMood({ gained: 0, answered: true, drawer: false })).toBe('sad');
		expect(revealMood({ gained: 0, answered: false, drawer: false })).toBe('think');
		expect(revealMood({ gained: 0, answered: false, drawer: true })).toBe('sad');
	});

	it('hebt beim Jubeln beide Arme', () => {
		const [left, right] = armAngles('cheer');
		expect(left).toBeGreaterThan(90);
		expect(right).toBeLessThan(-90);
		expect(armAngles('idle')).toEqual([14, -14]);
		expect(armAngles('wave')[1]).toBeLessThan(-90);
	});
});
