import { describe, expect, it } from 'vitest';
import {
	bestOffer,
	fold,
	itemWords,
	matchScore,
	offerMatches,
	offerValidOn,
	searchTerm,
	unitPrice,
	validUntil,
	type OfferLike
} from './offers.js';
import { parsePrice, priceItem, priceTotal, scalePrice, typicalPrice } from './prices.js';

function offer(over: Partial<OfferLike>): OfferLike {
	return {
		id: '1',
		name: 'Vollmilch',
		brand: null,
		retailer: 'Lidl',
		retailerKey: 'lidl',
		price: 99,
		oldPrice: null,
		basePrice: null,
		size: '1 l',
		pack: '1 l',
		description: null,
		category: null,
		validFrom: '2026-12-20T00:00:00.000Z',
		validTo: '2026-12-26T22:59:59.000Z',
		image: null,
		url: 'https://www.marktguru.de/offers/1',
		...over
	};
}

describe('Angebote zuordnen', () => {
	it('Wörter und Suchbegriff', () => {
		expect(fold('Bio-Äpfel (süß)')).toBe('bio aepfel suess');
		expect(itemWords('Bio-Eier (Freiland)')).toEqual(['eier', 'freiland']);
		expect(searchTerm('2 Packungen')).toBe(null);
		expect(searchTerm('H-Milch')).toBe('milch');
	});
	it('passt auf das Kernwort am Ende oder die Kategorie', () => {
		const milk = itemWords('Milch');
		const o = (name: string, brand: string | null = null, category: string | null = null) => ({
			name,
			brand,
			category
		});
		expect(matchScore(milk, o('Frische Vollmilch 3,5 %'))).toBe(2);
		expect(matchScore(milk, o('Haltbare Milch', 'Weihenstephan', 'Milch'))).toBe(2);
		expect(matchScore(milk, o('Milchschokolade', 'Milka'))).toBe(0);
		expect(matchScore(milk, o('Schoko-Milch-Riegel', 'Choceur', 'Schokoladen'))).toBe(0);
		expect(matchScore(milk, o('Milch Reis', 'Müller', 'Desserts'))).toBe(0);
		// Marke allein reicht nicht
		expect(matchScore(milk, o('Hartkäse', 'Salzburg Milch', 'Käse'))).toBe(0);
		const butter = itemWords('Butter');
		expect(matchScore(butter, o('Extra', 'Kerrygold', 'Butter'))).toBe(1);
		expect(matchScore(butter, o('Kräuter-Butter', 'Meggle', 'Butter'))).toBe(2);
		expect(matchScore(butter, o('Butter Croissant', 'Bridor', 'Tiefkühlbackwaren'))).toBe(0);
		expect(matchScore(itemWords('Eier'), o('Eierlikör', 'Verpoorten', 'Liköre'))).toBe(0);
		expect(offerMatches(itemWords('Tomaten'), o('Rispentomate'))).toBe(true);
		expect(offerMatches(itemWords('Kaffee'), o('Krönung', 'Jacobs', 'Kaffee'))).toBe(true);
		expect(offerMatches(itemWords('Kaffee'), o('Krönung', 'Jacobs'))).toBe(false);
		expect(matchScore(itemWords('Haltbare Milch'), o('H-Milch', null, 'Milch'))).toBe(0);
		expect(matchScore(itemWords('Haltbare Milch'), o('Haltbare Vollmilch'))).toBe(2);
		expect(offerMatches([], o('x'))).toBe(false);
		expect(matchScore(itemWords('Eier'), o('Croissants', 'Knack & Back', 'Eier-Teigwaren'))).toBe(
			0
		);
		expect(matchScore(itemWords('Eier'), o('Freilandeier M', 'Gut Bio', 'Eier'))).toBe(1);
		expect(
			matchScore(itemWords('Schmand'), o('Original', 'Milram', 'Sahne, Schmand und Crème fraîche'))
		).toBe(1);
	});
	it('Gültigkeit und günstigstes Angebot der gewählten Märkte', () => {
		const old = offer({ id: '2', price: 50, validTo: '2026-12-19T22:59:59.000Z' });
		const aldi = offer({ id: '3', price: 105, retailer: 'Aldi Süd', retailerKey: 'aldi-sued' });
		const lidl = offer({ id: '4', price: 99 });
		expect(offerValidOn(old, '2026-12-21')).toBe(false);
		expect(offerValidOn(lidl, '2026-12-26')).toBe(true);
		expect(offerValidOn(lidl, '2026-12-27')).toBe(false);
		const day = '2026-12-21';
		expect(bestOffer('Milch', [aldi, old, lidl], { day, retailers: [] })?.id).toBe('4');
		expect(bestOffer('Milch', [aldi, old, lidl], { day, retailers: ['aldi-sued'] })?.id).toBe('3');
		expect(bestOffer('Butter', [aldi, lidl], { day, retailers: [] })).toBe(null);
		// Name schlägt Kategorie, auch wenn die Kategorie-Treffer billiger sind
		const marge = offer({
			id: '5',
			name: 'Original',
			brand: 'Lätta',
			category: 'Butter',
			price: 99
		});
		const butter = offer({ id: '6', name: 'Markenbutter', category: 'Butter', price: 149 });
		expect(bestOffer('Butter', [marge, butter], { day, retailers: [] })?.id).toBe('6');
		expect(bestOffer('Butter', [marge], { day, retailers: [] })?.id).toBe('5');
		// Preis je Liter entscheidet, nicht der Packungspreis
		const drink = offer({ id: '7', name: 'Müllermilch', price: 79, pack: '0.4 l' });
		const milk = offer({ id: '8', name: 'Haltbare Milch', price: 99, pack: '1 l' });
		expect(bestOffer('Milch', [drink, milk], { day, retailers: [] })?.id).toBe('8');
		expect(unitPrice(drink)).toBeCloseTo(197.5);
		expect(unitPrice(offer({ price: 299, pack: '8 Stk' }))).toBeCloseTo(37.375);
		expect(unitPrice(offer({ price: 299, pack: null }))).toBe(299);
	});
	it('„bis Sa“', () => {
		expect(validUntil('2026-12-26T22:59:59.000Z', '2026-12-21')).toBe('bis Sa');
		expect(validUntil('2026-12-21T10:00:00.000Z', '2026-12-21')).toBe('nur heute');
		expect(validUntil('2027-01-03T10:00:00.000Z', '2026-12-21')).toBe('bis 3.1.');
		expect(validUntil('2026-12-20T10:00:00.000Z', '2026-12-21')).toBe(null);
		expect(validUntil(null, '2026-12-21')).toBe(null);
	});
});

describe('Preise', () => {
	it('typische Preise: genauere Einträge zuerst', () => {
		expect(typicalPrice('Vollmilch')?.pack).toBe('1 l');
		expect(typicalPrice('Hafermilch')?.cents).toBe(149);
		expect(typicalPrice('Passierte Tomaten')?.pack).toBe('500 g');
		expect(typicalPrice('Tomaten')?.pack).toBe('1 kg');
		expect(typicalPrice('Milchschokolade')?.pack).toBe('100 g');
		expect(typicalPrice('Irgendwas')).toBe(null);
	});
	it('rechnet auf die Menge um', () => {
		expect(scalePrice(179, '250 g', '500 g')).toBe(358);
		expect(scalePrice(109, '1 l', '2 Liter')).toBe(218);
		expect(scalePrice(299, '10 Stück', '6')).toBe(179);
		expect(scalePrice(229, '1 kg', '6', { each: 180 })).toBe(247);
		expect(scalePrice(35, '1 Stück', '1 kg', { each: 100 })).toBe(350);
		expect(scalePrice(99, '500 g', '3 Pck.')).toBe(297);
		expect(scalePrice(99, '500 g', '2x')).toBe(198);
		expect(scalePrice(99, '500 g', null)).toBe(99);
		expect(scalePrice(99, '500 g', 'etwas')).toBe(99);
	});
	it('Reihenfolge: übernommenes Angebot, Angebot, eigener Preis, typischer Preis', () => {
		const milk = { name: 'Milch', quantity: '2 l' };
		expect(priceItem(milk, { taken: { cents: 89 } })).toEqual({
			cents: 89,
			source: 'offer',
			ownCents: null
		});
		expect(priceItem(milk, { offer: { price: 99, pack: '1 l' } })?.cents).toBe(198);
		// Großpackung im Angebot, keine Menge auf der Liste: übliche Menge (1 l)
		expect(
			priceItem({ name: 'Milch', quantity: null }, { offer: { price: 800, pack: '12 l' } })?.cents
		).toBe(67);
		expect(priceItem(milk, { own: { cents: 115, quantity: '1 l' } })).toEqual({
			cents: 230,
			source: 'own',
			ownCents: 115
		});
		expect(priceItem(milk, {})).toEqual({ cents: 218, source: 'typical', ownCents: null });
		expect(priceItem({ name: 'Gummistiefel', quantity: null }, {})).toBe(null);
	});
	it('Summe', () => {
		expect(
			priceTotal([
				{ cents: 100, source: 'offer', ownCents: null },
				{ cents: 250, source: 'typical', ownCents: null },
				{ cents: 50, source: 'own', ownCents: 50 },
				null
			])
		).toEqual({ cents: 400, estimated: 1, unknown: 1, offers: 1, count: 4 });
	});
	it('Preis eingeben', () => {
		expect(parsePrice('1,49')).toBe(149);
		expect(parsePrice(' 2.5 € ')).toBe(250);
		expect(parsePrice('3')).toBe(300);
		expect(parsePrice('')).toBe(null);
		expect(parsePrice('drei')).toBeNaN();
		expect(parsePrice('1,499')).toBeNaN();
	});
});
