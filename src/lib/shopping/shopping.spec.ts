import { describe, expect, it } from 'vitest';
import { guessCategoryFromDictionary } from './dictionary';
import { itemKey, parseItemInput } from './parse';
import { normalizeOrder, CATEGORY_KEYS } from './categories';

describe('parseItemInput', () => {
	it.each([
		['Milch', { name: 'Milch', quantity: null }],
		['2 l Milch', { name: 'Milch', quantity: '2 l' }],
		['500g Hackfleisch', { name: 'Hackfleisch', quantity: '500g' }],
		['Eier 10', { name: 'Eier', quantity: '10' }],
		['3x Joghurt', { name: 'Joghurt', quantity: '3x' }],
		['zwei Gurken', { name: 'Gurken', quantity: 'zwei' }],
		['eine Gurke', { name: 'Eine Gurke', quantity: null }],
		['  bananen  ', { name: 'Bananen', quantity: null }],
		['1,5 kg Kartoffeln', { name: 'Kartoffeln', quantity: '1,5 kg' }],
		['7up', { name: '7up', quantity: null }]
	])('%s', (input, expected) => {
		expect(parseItemInput(input)).toEqual(expected);
	});

	it('normalisiert Schlüssel', () => {
		expect(itemKey('  Bio  Milch ')).toBe('bio milch');
	});
});

describe('Kategorie-Erkennung', () => {
	it.each([
		['Milch', 'kuehlregal'],
		['Hafermilch', 'kuehlregal'],
		['Milchschokolade', 'suesses'],
		['Bananen', 'obst_gemuese'],
		['Tomaten', 'obst_gemuese'],
		['passierte Tomaten', 'vorrat'],
		['Vollkornbrot', 'backwaren'],
		['Klopapier', 'drogerie'],
		['Spülmaschinen-Tabs', 'haushalt'],
		['TK-Erbsen', 'tiefkuehl'],
		['Apfelsaft', 'getraenke'],
		['Eier', 'kuehlregal'],
		['Windeln', 'baby_tier'],
		['Eis', 'tiefkuehl'],
		['Reiswaffeln', 'suesses']
	])('%s → %s', (name, category) => {
		expect(guessCategoryFromDictionary(name)).toBe(category);
	});

	it('unbekannte Artikel ergeben null', () => {
		expect(guessCategoryFromDictionary('Geschenkpapier')).toBeNull();
	});
});

describe('normalizeOrder', () => {
	it('ergänzt fehlende und entfernt unbekannte Kategorien', () => {
		const order = normalizeOrder(['getraenke', 'unbekannt', 'obst_gemuese', 'getraenke']);
		expect(order.slice(0, 2)).toEqual(['getraenke', 'obst_gemuese']);
		expect(order).toHaveLength(CATEGORY_KEYS.length);
	});
});
