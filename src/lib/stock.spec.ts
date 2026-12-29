import { describe, expect, it } from 'vitest';
import {
	estimateShelfDays,
	parseStapleCount,
	parseStapleLevel,
	parseStockSpeech,
	sameStaple,
	stapleNeedsRestock,
	stockName
} from './stock';

describe('estimateShelfDays', () => {
	it('schätzt Reste vorsichtig', () => {
		expect(estimateShelfDays('Bolognese', 'leftover')).toBe(2);
		expect(estimateShelfDays('Reis mit Gemüse', 'leftover')).toBe(1);
		expect(estimateShelfDays('Lachs', 'leftover')).toBe(1);
		expect(estimateShelfDays('Kürbissuppe', 'leftover')).toBe(3);
		expect(estimateShelfDays('Lasagne', 'leftover')).toBe(3);
		expect(estimateShelfDays('Irgendwas', 'leftover')).toBe(2);
	});

	it('schätzt Angebrochenes', () => {
		expect(estimateShelfDays('Sahne', 'opened')).toBe(3);
		expect(estimateShelfDays('Tomatenmark', 'opened')).toBe(4);
		expect(estimateShelfDays('Frischkäse', 'opened')).toBe(7);
		expect(estimateShelfDays('Ketchup', 'opened')).toBe(60);
		expect(estimateShelfDays('Gläschen Karotte', 'opened')).toBe(1);
		expect(estimateShelfDays('Etwas', 'opened')).toBe(4);
	});
});

describe('parseStockSpeech', () => {
	it('erkennt Reste', () => {
		expect(parseStockSpeech('Reste Bolognese')).toEqual({ kind: 'leftover', name: 'Bolognese' });
		expect(parseStockSpeech('Wir haben noch Reste von der Lasagne')).toEqual({
			kind: 'leftover',
			name: 'Lasagne'
		});
		expect(parseStockSpeech('Es ist noch Suppe übrig')).toEqual({
			kind: 'leftover',
			name: 'Suppe'
		});
		expect(parseStockSpeech('Die Bolognese ist übrig')).toEqual({
			kind: 'leftover',
			name: 'Bolognese'
		});
		expect(parseStockSpeech('Chili übrig im Kühlschrank')).toEqual({
			kind: 'leftover',
			name: 'Chili'
		});
	});

	it('erkennt Angebrochenes', () => {
		expect(parseStockSpeech('Die Sahne ist angebrochen')).toEqual({
			kind: 'opened',
			name: 'Sahne'
		});
		expect(parseStockSpeech('Ich habe die Milch aufgemacht')).toEqual({
			kind: 'opened',
			name: 'Milch'
		});
		expect(parseStockSpeech('Tomatenmark angebrochen')).toEqual({
			kind: 'opened',
			name: 'Tomatenmark'
		});
	});

	it('lässt anderes in Ruhe', () => {
		expect(parseStockSpeech('Was ist noch übrig?')).toBeNull();
		expect(parseStockSpeech('Es ist nichts übrig')).toBeNull();
		expect(parseStockSpeech('Wer hat die Tür aufgemacht?')).toBeNull();
		expect(parseStockSpeech('Wie viel Geld ist übrig')).toBeNull();
		expect(parseStockSpeech('Ich habe aufgemacht')).toBeNull();
		expect(parseStockSpeech('Stell einen Timer auf 5 Minuten')).toBeNull();
	});
});

describe('Grundvorrat', () => {
	it('erkennt Füllstände', () => {
		expect(parseStapleLevel('Mehl wird knapp')).toEqual({ name: 'Mehl', level: 'low' });
		expect(parseStapleLevel('Das Klopapier geht zur Neige')).toEqual({
			name: 'Klopapier',
			level: 'low'
		});
		expect(parseStapleLevel('Der Reis ist fast leer')).toEqual({ name: 'Reis', level: 'low' });
		expect(parseStapleLevel('Nudeln sind nur noch halb voll')).toEqual({
			name: 'Nudeln',
			level: 'half'
		});
		expect(parseStapleLevel('Wir haben Mehl aufgefüllt')).toEqual({ name: 'Mehl', level: 'full' });
		expect(parseStapleLevel('Die Zeit wird knapp')).toBeNull();
		expect(parseStapleLevel('Es wird knapp')).toBeNull();
	});

	it('erkennt Bestände nur mit „noch“', () => {
		expect(parseStapleCount('Wir haben noch 3 Rollen Klopapier')).toEqual({
			name: 'Klopapier',
			count: 3
		});
		expect(parseStapleCount('Noch zwei Packungen Windeln da')).toEqual({
			name: 'Windeln',
			count: 2
		});
		expect(parseStapleCount('Noch 5 Minuten')).toBeNull();
		expect(parseStapleCount('Ich habe 3 Äpfel gegessen')).toBeNull();
		expect(parseStapleCount('Wie lange noch 3 Tage')).toBeNull();
	});

	it('meldet Nachkaufbedarf, mit Besuch früher', () => {
		const half = { level: 'half' as const, count: null, minCount: null };
		expect(stapleNeedsRestock(half)).toBe(false);
		expect(stapleNeedsRestock(half, true)).toBe(true);
		expect(stapleNeedsRestock({ level: 'low', count: null, minCount: null })).toBe(true);
		expect(stapleNeedsRestock({ level: 'full', count: 4, minCount: 2 })).toBe(false);
		expect(stapleNeedsRestock({ level: 'full', count: 4, minCount: 2 }, true)).toBe(true);
		expect(stapleNeedsRestock({ level: 'full', count: 2, minCount: 2 })).toBe(true);
	});

	it('vergleicht Namen locker', () => {
		expect(sameStaple('Klopapier', 'klopapier')).toBe(true);
		expect(sameStaple('Nudel', 'Nudeln')).toBe(true);
		expect(sameStaple('Mehl', 'Mehlwürmer')).toBe(true);
		expect(sameStaple('Reis', 'Mais')).toBe(false);
		expect(stockName('Sahne', 'opened')).toBe('Sahne (offen)');
		expect(stockName('Chili', 'leftover')).toBe('Reste Chili');
	});
});
