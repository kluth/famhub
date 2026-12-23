import { describe, expect, it } from 'vitest';
import {
	fold,
	fpCount,
	matchScore,
	parseCategories,
	parseProducts,
	parseTerms,
	subcategoriesFor,
	totals,
	type FpTerms
} from './flaschenpost';

const terms: FpTerms = {
	zip: '60311',
	city: 'Frankfurt',
	warehouseId: 7,
	minimumCents: 2900,
	fees: [
		{ below: 4900, feeCents: 390 },
		{ below: 6900, feeCents: 180 }
	]
};

const cats = parseCategories([
	{
		name: { 'de-DE': 'Wasser' },
		children: [
			{ externalId: '1', name: { 'de-DE': 'Spritzig' } },
			{ externalId: '2', name: { 'de-DE': 'Still' } }
		]
	},
	{
		name: { 'de-DE': 'Eier & Molkerei' },
		children: [
			{ externalId: '3', name: { 'de-DE': 'Eier' } },
			{ externalId: '4', name: { 'de-DE': 'Milch & Milchdrinks' } },
			{ externalId: '5', name: { 'de-DE': 'Joghurt & Skyr' } }
		]
	},
	{
		name: { 'de-DE': 'Obst & Gemüse' },
		children: [{ externalId: '6', name: { 'de-DE': 'Obst' } }]
	},
	{ name: { 'de-DE': 'Kaputt' }, children: [{ name: 'ohne Nummer' }] }
]);

describe('Flaschenpost: Lieferbedingungen', () => {
	it('liest Lager, Mindestbestellwert und Gebührenstufen', () => {
		expect(
			parseTerms('10115', {
				warehouseId: 36,
				cityName: 'Berlin',
				hasDeliveryFee: true,
				minimumOrderValue: 29,
				deliveryFee: 3.9,
				deliveryFeeReleaseLimit: 49,
				deliveryFee2: 1.8,
				deliveryFeeReleaseLimit2: 69
			})
		).toEqual({ ...terms, zip: '10115', city: 'Berlin', warehouseId: 36 });
	});
	it('ohne Lager wird nicht geliefert; ohne Gebühr keine Stufen', () => {
		expect(parseTerms('99999', { error: 'x' })).toBeNull();
		expect(parseTerms('99999', '<html>')).toBeNull();
		expect(
			parseTerms('1', {
				warehouseId: 1,
				hasDeliveryFee: false,
				deliveryFee: 3.9,
				deliveryFeeReleaseLimit: 49
			})?.fees
		).toEqual([]);
	});
});

describe('Flaschenpost: Katalog lesen', () => {
	it('überspringt kaputte Unterkategorien', () => {
		expect(cats.map((c) => c.id)).toEqual(['1', '2', '3', '4', '5', '6']);
		expect(cats[3]).toEqual({ id: '4', name: 'Milch & Milchdrinks', parent: 'Eier & Molkerei' });
		expect(parseCategories({})).toEqual([]);
	});

	it('macht aus jedem Gebinde eine Auswahl mit Pfand, Bild und Shop-Link', () => {
		const list = parseProducts([
			{
				key: '415',
				name: { 'de-DE': 'Gerolsteiner Sprudel' },
				slug: { 'de-DE': 'gerolsteiner-sprudel' },
				categories: [
					{
						obj: {
							name: { 'de-DE': 'Gerolsteiner' },
							slug: { 'de-DE': 'gerolsteiner' },
							custom: { type: { key: 'fp-category-brand' } }
						}
					},
					{
						obj: {
							name: { 'de-DE': 'Spritzig' },
							custom: { type: { key: 'fp-category-subcategory' } }
						}
					}
				],
				masterVariant: {
					sku: '565',
					attributes: [
						{ name: 'ArticleDescription', value: '12 x 1L (PET)' },
						{ name: 'DepositOverall', value: { centAmount: 330 } },
						{ name: 'IsAvailable', value: true }
					],
					price: {
						value: { centAmount: 999 },
						custom: {
							fields: { PricePerUnitText: '(0,83 €/L)', RegularPrice: { centAmount: 1199 } }
						}
					},
					images: [{ url: 'https://img2.flaschenpost.de/x/sprudel.png' }]
				},
				variants: [
					{
						sku: '566',
						attributes: [
							{ name: 'IsAvailable', value: false },
							{ name: 'DeliveryStateInfo', value: 'Bald wieder da!' }
						],
						price: { value: { centAmount: 729 } },
						images: [{ url: 'http://evil.example/x.png' }]
					},
					{ sku: '567', attributes: [] }
				]
			},
			{ key: '1', name: { 'de-DE': '' } },
			'kaputt'
		]);
		expect(list).toHaveLength(2);
		expect(list[0]).toEqual({
			key: '415',
			sku: '565',
			name: 'Gerolsteiner Sprudel',
			brand: 'Gerolsteiner',
			packaging: '12 x 1L (PET)',
			priceCents: 999,
			regularCents: 1199,
			depositCents: 330,
			unitPrice: '(0,83 €/L)',
			available: true,
			note: null,
			imageUrl: 'https://img2.flaschenpost.de/x/sprudel.png',
			url: 'https://www.flaschenpost.de/p/gerolsteiner/gerolsteiner-sprudel'
		});
		expect(list[1]).toMatchObject({
			sku: '566',
			available: false,
			note: 'Bald wieder da!',
			imageUrl: null,
			depositCents: 0,
			packaging: null
		});
	});
});

describe('Flaschenpost: Treffer finden', () => {
	const ids = (name: string) => subcategoriesFor(name, cats);
	it('nutzt Alltagswörter und Namen der Unterkategorien', () => {
		expect(ids('Wasser')).toEqual(['1', '2']);
		expect(ids('Sprudel')).toEqual(['1']);
		expect(ids('Milch')).toEqual(['4']);
		expect(ids('Eier')).toEqual(['3']);
		expect(ids('Bananen')).toEqual(['6']);
		expect(ids('Zahnseide')).toEqual([]);
		expect(ids('  ')).toEqual([]);
	});
	it('bewertet Marke und Namen, verfügbare Gebinde zuerst', () => {
		const p = { name: 'Gerolsteiner Sprudel', brand: 'Gerolsteiner', available: true };
		expect(matchScore('Gerolsteiner Sprudel', p)).toBeCloseTo(1.01);
		expect(matchScore('Sprudel', { ...p, available: false })).toBe(1);
		expect(matchScore('Rhön Sprudel', p)).toBeCloseTo(0.51);
		expect(matchScore('Milch', p)).toBe(0);
		expect(matchScore('', p)).toBe(0);
	});
	it('faltet Umlaute', () => {
		expect(fold('Säfte & Grüße!')).toBe('saefte gruesse');
	});
	it('zählt Kisten nur aus reinen Stückzahlen', () => {
		expect(fpCount('2')).toBe(2);
		expect(fpCount('3 Kisten')).toBe(3);
		expect(fpCount('1,5 l')).toBe(1);
		expect(fpCount(null)).toBe(1);
		expect(fpCount('99')).toBe(20);
		expect(fpCount('0')).toBe(1);
	});
});

describe('Flaschenpost: Summen', () => {
	const line = (priceCents: number, count = 1, depositCents = 330) => ({
		priceCents,
		depositCents,
		count
	});
	it('leerer Zettel kostet nichts', () => {
		expect(totals([], terms)).toEqual({
			goodsCents: 0,
			depositCents: 0,
			feeCents: 0,
			totalCents: 0,
			missingCents: 2900,
			nextFee: null
		});
	});
	it('unter dem Mindestbestellwert mit voller Gebühr', () => {
		expect(totals([line(699, 2), line(1299)], terms)).toEqual({
			goodsCents: 2697,
			depositCents: 990,
			feeCents: 390,
			totalCents: 4077,
			missingCents: 203,
			nextFee: { atCents: 4900, feeCents: 180 }
		});
	});
	it('Gebührenstufen bis zur freien Lieferung', () => {
		expect(totals([line(5000, 1, 0)], terms)).toMatchObject({
			feeCents: 180,
			nextFee: { atCents: 6900, feeCents: 0 }
		});
		expect(totals([line(6900, 1, 0)], terms)).toMatchObject({
			feeCents: 0,
			nextFee: null,
			totalCents: 6900
		});
	});
});
