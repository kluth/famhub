import { describe, expect, it } from 'vitest';
import {
	cleanBarcode,
	daysLeft,
	expiringSoon,
	expiryLabel,
	expiryTone,
	isValidGtin,
	shelfDate,
	useUpDishes,
	usesItem
} from './pantry.js';

const today = '2026-12-22';

describe('Haltbarkeit', () => {
	it('zählt die Tage bis zum MHD', () => {
		expect(daysLeft('2026-12-22', today)).toBe(0);
		expect(daysLeft('2027-01-02', today)).toBe(11);
		expect(daysLeft('2026-12-20', today)).toBe(-2);
		expect(shelfDate(today, 14)).toBe('2027-01-05');
	});

	it('beschreibt die Restzeit in Worten', () => {
		expect(expiryLabel('2026-12-19', today)).toBe('seit 3 Tagen abgelaufen');
		expect(expiryLabel('2026-12-21', today)).toBe('seit gestern abgelaufen');
		expect(expiryLabel('2026-12-22', today)).toBe('heute');
		expect(expiryLabel('2026-12-23', today)).toBe('morgen');
		expect(expiryLabel('2026-12-28', today)).toBe('in 6 Tagen');
		expect(expiryLabel('2026-12-29', today)).toBe('bis 29.12.');
		expect(expiryLabel('2027-03-01', today)).toBe('bis 01.03.2027');
	});

	it('färbt: abgelaufen/heute, bald (≤ 2 Tage), gut', () => {
		expect(expiryTone('2026-12-22', today)).toBe('gone');
		expect(expiryTone('2026-12-21', today)).toBe('gone');
		expect(expiryTone('2026-12-24', today)).toBe('soon');
		expect(expiryTone('2026-12-25', today)).toBe('ok');
	});

	it('listet bald Ablaufendes, Dringendstes zuerst', () => {
		const items = [
			{ name: 'Sahne', expiresOn: '2026-12-24' },
			{ name: 'Joghurt', expiresOn: '2026-12-21' },
			{ name: 'Nudeln', expiresOn: '2027-06-01' },
			{ name: 'Butter', expiresOn: '2026-12-24' }
		];
		expect(expiringSoon(items, today).map((i) => i.name)).toEqual(['Joghurt', 'Butter', 'Sahne']);
		expect(expiringSoon(items, today, 0).map((i) => i.name)).toEqual(['Joghurt']);
	});
});

describe('Aufbrauchen', () => {
	it('erkennt Zutaten trotz Menge, Mehrzahl und Wortteilen', () => {
		expect(usesItem('500 g Hackfleisch', 'Hackfleisch gemischt')).toBe(true);
		expect(usesItem('2 Tomaten', 'Tomate')).toBe(true);
		expect(usesItem('200 ml Schlagsahne', 'Sahne')).toBe(true);
		expect(usesItem('1 Zwiebel', 'Sahne')).toBe(false);
		// Kurze Wörter nur exakt: „Ei“ ist kein Teil von „Eis“
		expect(usesItem('Vanilleeis', 'Eis')).toBe(false);
	});

	it('schlägt eigene Rezepte vor, die am meisten aufbrauchen', () => {
		const dishes = [
			{ name: 'Lasagne', ingredients: ['500 g Hackfleisch', '200 ml Sahne', 'Nudelplatten'] },
			{ name: 'Bolognese', ingredients: ['Hackfleisch', 'Tomaten'] },
			{ name: 'Obstsalat', ingredients: ['Äpfel', 'Bananen'] },
			{ name: 'Auflauf', ingredients: ['Sahne', 'Kartoffeln'] }
		];
		const items = [{ name: 'Hackfleisch' }, { name: 'Sahne' }];
		const out = useUpDishes(items, dishes);
		expect(out.map((d) => [d.dish.name, d.uses])).toEqual([
			['Lasagne', ['Hackfleisch', 'Sahne']],
			['Auflauf', ['Sahne']],
			['Bolognese', ['Hackfleisch']]
		]);
		expect(useUpDishes(items, dishes, 1)).toHaveLength(1);
		expect(useUpDishes([{ name: 'Hackfleisch' }, { name: 'Hackfleisch' }], dishes)[0].uses).toEqual(
			['Hackfleisch']
		);
	});
});

describe('Strichcode', () => {
	it('prüft die Prüfziffer', () => {
		expect(isValidGtin('4006381333931')).toBe(true);
		expect(isValidGtin('4006381333932')).toBe(false);
		expect(isValidGtin('96385074')).toBe(true);
		expect(isValidGtin('036000291452')).toBe(true);
		expect(isValidGtin('12345')).toBe(false);
		expect(isValidGtin('abcdefgh')).toBe(false);
	});

	it('säubert Eingaben', () => {
		expect(cleanBarcode(' 4006381 333931 ')).toBe('4006381333931');
		expect(cleanBarcode('4006-381-333931')).toBe('4006381333931');
		expect(cleanBarcode('4006381333932')).toBeNull();
	});
});
