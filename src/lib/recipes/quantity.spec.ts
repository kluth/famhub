import { describe, expect, it } from 'vitest';
import {
	addQuantities,
	formatQuantity,
	ingredientText,
	isPantryStaple,
	parseIngredientLine,
	parseMeasure,
	parseNumber,
	parseQuantity,
	scaleIngredient,
	shoppingQuantity
} from './quantity.js';
import { searchTermToEnglish, translateIngredient } from './translate.js';

describe('parseNumber', () => {
	it.each([
		['2', 2],
		['1,5', 1.5],
		['1.5', 1.5],
		['1/2', 0.5],
		['1 1/2', 1.5],
		['½', 0.5],
		['1½', 1.5],
		['1 ½', 1.5],
		['¾', 0.75],
		['1/0', null],
		['abc', null]
	])('%s → %s', (text, value) => {
		expect(parseNumber(text)).toBe(value);
	});
});

describe('parseIngredientLine (deutsch, z. B. Chefkoch)', () => {
	it.each([
		['200 g Mehl', { amount: 200, unit: 'g', name: 'Mehl', note: null }],
		['200g Mehl', { amount: 200, unit: 'g', name: 'Mehl', note: null }],
		['1,5 kg Kartoffeln', { amount: 1.5, unit: 'kg', name: 'Kartoffeln', note: null }],
		['2 EL Olivenöl', { amount: 2, unit: 'EL', name: 'Olivenöl', note: null }],
		['½ TL Salz', { amount: 0.5, unit: 'TL', name: 'Salz', note: null }],
		['2 Zwiebel(n)', { amount: 2, unit: null, name: 'Zwiebeln', note: null }],
		['1 Zwiebel(n)', { amount: 1, unit: null, name: 'Zwiebel', note: null }],
		['1 Pck. Vanillezucker', { amount: 1, unit: 'Pck.', name: 'Vanillezucker', note: null }],
		['2 Zehen Knoblauch', { amount: 2, unit: 'Zehe', name: 'Knoblauch', note: null }],
		['1 Prise Zucker', { amount: 1, unit: 'Prise', name: 'Zucker', note: null }],
		['Salz und Pfeffer', { amount: null, unit: null, name: 'Salz und Pfeffer', note: null }],
		['250 ml Milch, lauwarm', { amount: 250, unit: 'ml', name: 'Milch', note: 'lauwarm' }],
		['200 g Mehl (Type 405)', { amount: 200, unit: 'g', name: 'Mehl', note: 'Type 405' }],
		['2-3 Tomaten', { amount: 3, unit: null, name: 'Tomaten', note: null }],
		['1 große Zwiebel', { amount: 1, unit: null, name: 'Zwiebel', note: 'große' }]
	])('%s', (line, expected) => {
		expect(parseIngredientLine(line, 'de')).toEqual(expected);
	});
});

describe('parseIngredientLine (englisch)', () => {
	it('rechnet Unzen, Pfund und Tassen um und übersetzt', () => {
		expect(parseIngredientLine('8 oz spaghetti', 'en')).toMatchObject({
			unit: 'g',
			name: 'Spaghetti'
		});
		expect(parseIngredientLine('8 oz spaghetti', 'en').amount).toBeCloseTo(226.8);
		expect(parseIngredientLine('1 lb ground beef', 'en')).toMatchObject({
			unit: 'g',
			name: 'Rinderhack'
		});
		expect(parseIngredientLine('2 cups flour', 'en')).toEqual({
			amount: 250,
			unit: 'g',
			name: 'Mehl',
			note: null
		});
		expect(parseIngredientLine('1 cup milk', 'en')).toEqual({
			amount: 240,
			unit: 'ml',
			name: 'Milch',
			note: null
		});
		expect(parseIngredientLine('2 cloves garlic, minced', 'en')).toEqual({
			amount: 2,
			unit: 'Zehe',
			name: 'Knoblauch',
			note: 'minced'
		});
	});
});

describe('parseMeasure (TheMealDB)', () => {
	it.each([
		['1 cup', 'Rice', { amount: 185, unit: 'g', name: 'Reis' }],
		['200g', 'Spaghetti', { amount: 200, unit: 'g', name: 'Spaghetti' }],
		['2 tbs', 'Olive Oil', { amount: 2, unit: 'EL', name: 'Olivenöl' }],
		['1/2 tsp', 'Salt', { amount: 0.5, unit: 'TL', name: 'Salz' }],
		['Pinch', 'Salt', { amount: 1, unit: 'Prise', name: 'Salz' }],
		['To taste', 'Black Pepper', { amount: null, unit: null, name: 'Schwarzer Pfeffer' }],
		['2 large', 'Onions', { amount: 2, unit: null, name: 'Zwiebeln' }],
		['3', 'Eggs', { amount: 3, unit: null, name: 'Eier' }],
		['1 can', 'Chopped Tomatoes', { amount: 1, unit: 'Dose', name: 'Gehackte Tomaten (Dose)' }]
	])('%s %s', (measure, ingredient, expected) => {
		expect(parseMeasure(measure, ingredient)).toMatchObject(expected);
	});
	it('merkt sich Zusätze', () => {
		expect(parseMeasure('2 large', 'Onions').note).toBe('large');
		expect(parseMeasure('To taste', 'Black Pepper').note).toBe('To taste');
	});
});

describe('Portionen und Formatierung', () => {
	it('rechnet auf andere Portionen um und rundet sinnvoll', () => {
		const mehl = parseIngredientLine('300 g Mehl');
		expect(formatQuantity(scaleIngredient(mehl, 6 / 4).amount, 'g')).toBe('450 g');
		expect(formatQuantity(scaleIngredient(mehl, 4).amount, 'g')).toBe('1,2 kg');
		expect(formatQuantity(0.4, 'kg')).toBe('400 g');
		expect(formatQuantity(1.5, 'EL')).toBe('1½ EL');
		expect(formatQuantity(0.3, 'TL')).toBe('¼ TL');
		expect(formatQuantity(3, null)).toBe('3');
		expect(formatQuantity(null, 'Prise')).toBe('Prise');
		expect(formatQuantity(null, null)).toBeNull();
		expect(formatQuantity(7.25, 'g')).toBe('7,3 g');
		expect(formatQuantity(123, 'ml')).toBe('125 ml');
	});
	it('rundet Stückzahlen für den Einkauf auf', () => {
		const zwiebeln = scaleIngredient(parseIngredientLine('1 Zwiebel'), 1.5);
		expect(shoppingQuantity(zwiebeln)).toBe('2');
		expect(shoppingQuantity(scaleIngredient(parseIngredientLine('1 EL Öl'), 1.5))).toBe('1½ EL');
		expect(shoppingQuantity(parseIngredientLine('Salz'))).toBeNull();
	});
	it('Zeile für Lieblingsgerichte', () => {
		expect(ingredientText(parseIngredientLine('500 g Hackfleisch'))).toBe('500 g Hackfleisch');
		expect(ingredientText(parseIngredientLine('Salz'))).toBe('Salz');
	});
});

describe('addQuantities', () => {
	it.each([
		['200 g', '300 g', '500 g'],
		['1 kg', '500 g', '1,5 kg'],
		['500 ml', '1 l', '1,5 l'],
		['2', '3', '5'],
		['2 EL', '1 EL', '3 EL'],
		['2 EL', '100 ml', '2 EL + 100 ml'],
		[null, '2', '2'],
		['2', null, '2'],
		['1 Pck.', '1 Pck.', '2 Pck.'],
		['1 Dose', '2 Dosen', '3 Dosen']
	])('%s + %s = %s', (a, b, sum) => {
		expect(addQuantities(a, b)).toBe(sum);
	});
	it('parseQuantity', () => {
		expect(parseQuantity('1,5 kg')).toEqual({ amount: 1.5, unit: 'kg' });
		expect(parseQuantity('3')).toEqual({ amount: 3, unit: null });
		expect(parseQuantity('etwas')).toBeNull();
	});
});

it('Vorrat erkennen', () => {
	expect(isPantryStaple('Salz')).toBe(true);
	expect(isPantryStaple('Olivenöl')).toBe(true);
	expect(isPantryStaple('Salzstangen')).toBe(false);
	expect(isPantryStaple('Mehl')).toBe(false);
});

it('Übersetzung', () => {
	expect(translateIngredient('Chicken Breasts')).toBe('Hähnchenbrust');
	expect(translateIngredient('Carrots')).toBe('Karotten');
	expect(translateIngredient('Gochujang')).toBe('Gochujang');
	expect(searchTermToEnglish('Hähnchen Curry')).toBe('chicken curry');
	expect(searchTermToEnglish('Lasagne')).toBe('Lasagne');
	expect(searchTermToEnglish('Kartoffelsuppe')).toBe('potato soup');
	expect(searchTermToEnglish('Apfelkuchen')).toBe('apple cake');
	expect(searchTermToEnglish('Gemüsesuppe')).toBe('vegetable soup');
	expect(searchTermToEnglish('Quatschwort')).toBe('Quatschwort');
});
