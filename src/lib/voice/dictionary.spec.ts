import { describe, expect, it } from 'vitest';
import { applyDictionary, cleanEntry, correctionPair } from './dictionary.js';

describe('Familien-Wörterbuch', () => {
	it('ersetzt ganze Wörter, egal wie geschrieben', () => {
		const dict = [{ heard: 'Brötle', means: 'Brötchen' }];
		expect(applyDictionary('Schreib brötle auf', dict)).toBe('Schreib Brötchen auf');
		expect(applyDictionary('Brötlefest', dict)).toBe('Brötlefest');
		expect(applyDictionary('BRÖTLE, Milch', dict)).toBe('Brötchen, Milch');
	});
	it('mehrere Wörter und längere zuerst', () => {
		const dict = [
			{ heard: 'Schatz', means: 'Mama' },
			{ heard: 'Oma  Gerda', means: 'Oma' }
		];
		expect(applyDictionary('Wann kommt Oma Gerda?', dict)).toBe('Wann kommt Oma?');
		expect(applyDictionary('Wo ist Schatz', dict)).toBe('Wo ist Mama');
	});
	it('Sonderzeichen sind kein Muster', () => {
		expect(applyDictionary('a.b und axb', [{ heard: 'a.b', means: 'c' }])).toBe('c und axb');
	});
	it('prüft Einträge', () => {
		expect(cleanEntry('  Mimi ', 'Lina')).toEqual({ heard: 'Mimi', means: 'Lina' });
		expect(cleanEntry('lina', 'Lina')).toBeNull();
		expect(cleanEntry('', 'x')).toBeNull();
		expect(cleanEntry('?!', 'x')).toBeNull();
		expect(cleanEntry('a'.repeat(60), 'b')?.heard).toHaveLength(40);
	});
});

describe('Lernen aus Korrekturen', () => {
	it('genau ein anderes Wort', () => {
		expect(correctionPair('Schreib Brötle auf', 'Schreib Brötchen auf')).toEqual({
			heard: 'brötle',
			means: 'brötchen'
		});
	});
	it('sonst kein Vorschlag', () => {
		expect(correctionPair('blabla', 'Wie spät ist es')).toBeNull();
		expect(correctionPair('Schreib Brötle Mich auf', 'Schreib Brötchen Milch auf')).toBeNull();
		expect(correctionPair('gleich', 'gleich')).toBeNull();
		expect(correctionPair('a Ding', 'b Ding')).toBeNull();
		expect(correctionPair('', 'x')).toBeNull();
	});
});
