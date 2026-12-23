import { describe, expect, it } from 'vitest';
import { wakeGrammar, wakeHeard } from './wake.js';

describe('Grammatik fürs Aktivierungswort', () => {
	const grammar = JSON.parse(wakeGrammar('hallo tablet', ['Lina', 'Oma Gisela'])) as string[];

	it('Aktivierungswort vorn, Unbekanntes hinten, keine Doppelten', () => {
		expect(grammar[0]).toBe('hallo tablet');
		expect(grammar.at(-1)).toBe('[unk]');
		expect(new Set(grammar).size).toBe(grammar.length);
	});
	it('„hallo“ allein und Namen fangen Grüße auf, „tablet“ allein gibt es nicht', () => {
		expect(grammar).toContain('hallo');
		expect(grammar).toEqual(expect.arrayContaining(['lina', 'oma', 'gisela', 'papa']));
		expect(grammar).not.toContain('tablet');
		// Ähnliche Wörter bleiben drin: „Wo ist das Tablett?“
		expect(grammar).toContain('tablett');
	});
	it('andere Aktivierungswörter', () => {
		const g = JSON.parse(wakeGrammar('hallo kalender')) as string[];
		expect(g[0]).toBe('hallo kalender');
		expect(g).not.toContain('kalender');
		expect(g).toContain('tablett');
	});
});

describe('Aktivierungswort gehört?', () => {
	it('im Endergebnis genügt es', () => {
		expect(wakeHeard('hallo tablet', 'hallo tablet', true)).toBe(true);
		expect(wakeHeard('na hallo tablet', 'hallo tablet', true)).toBe(true);
	});
	it('im Zwischenergebnis erst, wenn ein Wort folgt', () => {
		expect(wakeHeard('hallo tablet', 'hallo tablet', false)).toBe(false);
		expect(wakeHeard('hallo tablet was', 'hallo tablet', false)).toBe(true);
	});
	it('nichts anderes', () => {
		expect(wakeHeard('hallo tante petra', 'hallo tablet', true)).toBe(false);
		expect(wakeHeard('tablet hallo', 'hallo tablet', true)).toBe(false);
		expect(wakeHeard('', 'hallo tablet', true)).toBe(false);
	});
});
