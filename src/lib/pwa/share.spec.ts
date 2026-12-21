import { describe, expect, it } from 'vitest';
import {
	MAX_SHARED_ITEMS,
	readShared,
	sharedNote,
	shoppingCandidates,
	shoppingListText
} from './share';

describe('readShared', () => {
	it('liest Titel, Text und Link, gekürzt und begrenzt', () => {
		const params = new URLSearchParams({ title: ' Rezept ', text: 'x'.repeat(6000) });
		const shared = readShared(params);
		expect(shared.title).toBe('Rezept');
		expect(shared.text).toHaveLength(5000);
		expect(shared.url).toBe('');
	});
});

describe('sharedNote', () => {
	it('setzt Titel, Text und Link zusammen', () => {
		expect(sharedNote({ title: 'Lasagne', text: 'Für Sonntag', url: 'https://r.example/1' })).toBe(
			'Lasagne\nFür Sonntag\nhttps://r.example/1'
		);
	});

	it('lässt weg, was schon im Text steht', () => {
		expect(
			sharedNote({
				title: 'Lasagne',
				text: 'Lasagne: https://r.example/1',
				url: 'https://r.example/1'
			})
		).toBe('Lasagne: https://r.example/1');
	});

	it('nur ein Link oder nur ein Titel', () => {
		expect(sharedNote({ title: '', text: '', url: 'https://a.example' })).toBe('https://a.example');
		expect(sharedNote({ title: 'Nur Titel', text: '', url: '' })).toBe('Nur Titel');
		expect(sharedNote({ title: '', text: '', url: '' })).toBe('');
	});

	it('passt auf einen Zettel', () => {
		expect(sharedNote({ title: '', text: 'a'.repeat(900), url: '' })).toHaveLength(500);
	});
});

describe('shoppingCandidates', () => {
	it('eine Zeile je Artikel, Aufzählungszeichen weg', () => {
		expect(
			shoppingCandidates(
				'Einkauf:\n- 2 l Milch\n* Eier\n• Brot\n1. Butter\n2) Käse\n[ ] Äpfel\n[x] Birnen\n☐ Salz\n\n'
			)
		).toEqual([
			'Einkauf:',
			'2 l Milch',
			'Eier',
			'Brot',
			'Butter',
			'Käse',
			'Äpfel',
			'Birnen',
			'Salz'
		]);
	});

	it('alles in einer Zeile: Komma oder Semikolon trennen', () => {
		expect(shoppingCandidates('Milch, Eier;  Brot ,')).toEqual(['Milch', 'Eier', 'Brot']);
	});

	it('mehrere Zeilen werden nicht zusätzlich an Kommas getrennt', () => {
		expect(shoppingCandidates('Nudeln, Vollkorn\nTomaten')).toEqual([
			'Nudeln, Vollkorn',
			'Tomaten'
		]);
	});

	it('ohne Links, ohne Doppelte, ohne Romane', () => {
		expect(
			shoppingCandidates(
				`Milch\nhttps://shop.example/milch\nwww.example.de\nmilch\n  MILCH \n${'x'.repeat(81)}\n${'y'.repeat(80)}`
			)
		).toEqual(['Milch', 'y'.repeat(80)]);
	});

	it('Leerzeichen innerhalb werden zusammengezogen', () => {
		expect(shoppingCandidates('2   Liter\tMilch')).toEqual(['2 Liter Milch']);
	});

	it(`höchstens ${MAX_SHARED_ITEMS} Artikel`, () => {
		const text = Array.from({ length: 50 }, (_, i) => `Artikel ${i}`).join('\n');
		const items = shoppingCandidates(text);
		expect(items).toHaveLength(MAX_SHARED_ITEMS);
		expect(items.at(-1)).toBe(`Artikel ${MAX_SHARED_ITEMS - 1}`);
	});

	it('leerer Text', () => {
		expect(shoppingCandidates('')).toEqual([]);
		expect(shoppingCandidates('\n \n')).toEqual([]);
	});
});

describe('shoppingListText', () => {
	it('nur Offenes, mit Mengen', () => {
		expect(
			shoppingListText('Supermarkt', [
				{ name: 'Milch', quantity: '2 l', checked: false },
				{ name: 'Brot', quantity: null, checked: true },
				{ name: 'Eier', quantity: null, checked: false }
			])
		).toBe('🛒 Supermarkt\n• Milch (2 l)\n• Eier');
	});

	it('alles erledigt', () => {
		expect(shoppingListText('Drogerie', [{ name: 'Seife', quantity: null, checked: true }])).toBe(
			'🛒 Drogerie: alles erledigt!'
		);
	});
});
