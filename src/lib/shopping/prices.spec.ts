import { describe, expect, it } from 'vitest';
import {
	aliasScore,
	bestOffer,
	fold,
	itemWords,
	matchScore,
	offerFits,
	offerMatches,
	offerValidOn,
	searchTerm,
	unitPrice,
	validUntil,
	type OfferLike
} from './offers.js';
import {
	packsToBuy,
	parsePrice,
	priceItem,
	priceTotal,
	scalePrice,
	typicalPrice,
	type ItemPrice
} from './prices.js';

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
		// Über andere Namen: „Tempos“ sind Taschentücher
		const tissues = offer({
			id: '11',
			name: 'Papiertaschentücher',
			brand: 'Tempo',
			category: 'Drogerie',
			price: 199
		});
		expect(bestOffer('Tempos', [tissues], { day, retailers: [] })).toBe(null);
		expect(
			bestOffer('Tempos', [tissues], { day, retailers: [], aliases: ['Taschentücher'] })?.id
		).toBe('11');
		expect(aliasScore('Tempos', ['Taschentücher'], tissues)).toBe(2);
		expect(offerFits('Schwammerl', [], tissues)).toBe(false);
		// Preis je Liter entscheidet, nicht der Packungspreis
		const drink = offer({ id: '7', name: 'Müllermilch', price: 79, pack: '0.4 l' });
		const milk = offer({ id: '8', name: 'Haltbare Milch', price: 99, pack: '1 l' });
		expect(bestOffer('Milch', [drink, milk], { day, retailers: [] })?.id).toBe('8');
		expect(unitPrice(drink)).toBeCloseTo(197.5);
		expect(unitPrice(offer({ price: 299, pack: '8 Stk' }))).toBeCloseTo(37.375);
		expect(unitPrice(offer({ price: 299, pack: null }))).toBe(299);
		// Mehrfachpackungen und Mengen ohne Leerzeichen
		expect(unitPrice(offer({ price: 450, pack: '6 x 1,5 l' }))).toBeCloseTo(50);
		expect(unitPrice(offer({ price: 199, pack: '500g' }))).toBeCloseTo(398);
		const six = offer({ id: '9', name: 'Mineralwasser', price: 450, pack: '6 x 1,5 l' });
		const one = offer({ id: '10', name: 'Mineralwasser', price: 99, pack: '1,5 l' });
		expect(bestOffer('Wasser', [one, six], { day, retailers: [] })?.id).toBe('9');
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
	it('Mengen: ohne Leerzeichen, Mehrfachpackungen, Packungen und Kisten', () => {
		const typical = (name: string, quantity: string | null) =>
			priceItem({ name, quantity }, {})?.cents;
		expect(typical('Butter', '500g')).toBe(358);
		expect(typical('Mehl', '2kg')).toBe(138);
		expect(typical('Milch', '1,5l')).toBe(164);
		expect(typical('Butter', '3 x 200 g')).toBe(430);
		expect(typical('Butter', '3x200g')).toBe(430);
		expect(typical('Wasser', '6 × 1,5 l')).toBe(150);
		expect(typical('Eier', '2 Packungen')).toBe(598);
		expect(typical('Eier', '2 x 10 Stück')).toBe(598);
		expect(typical('Bananen', '1 Bund')).toBe(139);
		expect(typical('Cola', '2 Flaschen')).toBe(278);
		expect(typical('Wasser', '2 Kisten')).toBe(300);
		expect(typical('Bier', '1 Kasten')).toBe(1580);
		expect(typical('Sahne', '400 ml')).toBe(218);
		// Unverändert richtig
		expect(typical('Milch', '3')).toBe(327);
		expect(typical('Äpfel', '6')).toBe(247);
		expect(typical('Eier', '6')).toBe(179);
		expect(typical('Kartoffeln', '5 kg')).toBe(598);
	});
	it('eine bloße Zahl meint die übliche Menge, auch bei Großpackungen', () => {
		// Eigener Preis für 6 × 1 l, auf der Liste „2“ (Liter)
		expect(
			priceItem({ name: 'Milch', quantity: '2' }, { own: { cents: 600, quantity: '6 x 1 l' } })
				?.cents
		).toBe(200);
		expect(
			priceItem({ name: 'Milch', quantity: '2' }, { offer: { price: 800, pack: '12 x 1 l' } })
				?.cents
		).toBe(133);
		// Ohne übliche Menge: Zahl = Packungen
		expect(scalePrice(500, '1 kg', '2')).toBe(1000);
	});
	it('Reihenfolge: übernommenes Angebot, Angebot, eigener Preis, typischer Preis', () => {
		const milk = { name: 'Milch', quantity: '2 l' };
		// Übernommenes Angebot ohne gemerkte Packung (ältere Einträge): Preis wie übernommen
		expect(priceItem(milk, { taken: { cents: 89, pack: null } })).toEqual({
			cents: 89,
			source: 'offer',
			ownCents: null,
			offerCents: null
		});
		// … mit Packung: auf die Menge auf der Liste umgerechnet
		expect(priceItem(milk, { taken: { cents: 89, pack: '1 l' } })?.cents).toBe(178);
		expect(
			priceItem({ name: 'Milch', quantity: '3' }, { taken: { cents: 89, pack: '1 l' } })?.cents
		).toBe(267);
		expect(
			priceItem({ name: 'Milch', quantity: null }, { taken: { cents: 89, pack: '1 l' } })?.cents
		).toBe(89);
		// Vom Angebot angelegt: Menge = Packung
		expect(
			priceItem({ name: 'Milch', quantity: '6 x 1 l' }, { taken: { cents: 534, pack: '6 x 1 l' } })
				?.cents
		).toBe(534);
		expect(priceItem(milk, { offer: { price: 99, pack: '1 l' } })?.cents).toBe(198);
		// Großpackung im Angebot, keine Menge auf der Liste: übliche Menge (1 l)
		expect(
			priceItem({ name: 'Milch', quantity: null }, { offer: { price: 800, pack: '12 l' } })?.cents
		).toBe(67);
		expect(priceItem(milk, { own: { cents: 115, quantity: '1 l' } })).toEqual({
			cents: 230,
			source: 'own',
			ownCents: 115,
			offerCents: null
		});
		expect(priceItem(milk, {})).toEqual({
			cents: 218,
			source: 'typical',
			ownCents: null,
			offerCents: null
		});
		expect(priceItem({ name: 'Gummistiefel', quantity: null }, {})).toBe(null);
	});
	it('Summe', () => {
		const p = (cents: number, source: ItemPrice['source'], offerCents: number | null = null) => ({
			cents,
			source,
			ownCents: null,
			offerCents
		});
		expect(
			priceTotal([
				p(100, 'offer'),
				p(250, 'typical'),
				p(50, 'own'),
				p(159, 'picnic', 99),
				p(119, 'picnic', 129),
				null
			])
		).toEqual({
			cents: 678,
			estimated: 1,
			unknown: 1,
			offers: 1,
			picnic: 2,
			savings: 60,
			count: 6
		});
	});
	it('Picnic ist der Standard, Angebote ein eigener Eintrag', () => {
		const milk = { name: 'Milch', quantity: '2 l' };
		const known = {
			picnic: { cents: 119, pack: '1 Liter' },
			offer: { price: 99, pack: '1 l' },
			own: { cents: 115, quantity: '1 l' }
		};
		expect(priceItem(milk, known)).toEqual({
			cents: 238,
			source: 'picnic',
			ownCents: 115,
			offerCents: 198
		});
		// Selbst übernommenes Angebot gilt
		expect(priceItem(milk, { ...known, taken: { cents: 89, pack: '1 l' } })).toMatchObject({
			cents: 178,
			source: 'offer',
			offerCents: null
		});
		// Ohne Picnic wie bisher
		expect(priceItem(milk, { offer: known.offer })).toMatchObject({ cents: 198, source: 'offer' });
		// Ganze Packungen: 2 Bananen aus dem 5er-Bund = 1 Bund, 500 g Hack bei 400 g = 2
		expect(
			priceItem({ name: 'Bananen', quantity: '2' }, { picnic: { cents: 179, pack: '5 Stück' } })
				?.cents
		).toBe(179);
		expect(
			priceItem(
				{ name: 'Hackfleisch', quantity: '500 g' },
				{ picnic: { cents: 349, pack: '400 g' } }
			)?.cents
		).toBe(698);
		expect(
			priceItem({ name: 'Milch', quantity: null }, { picnic: { cents: 119, pack: '1 Liter' } })
				?.cents
		).toBe(119);
	});
	it('ganze Packungen', () => {
		expect(packsToBuy('Milch', '3', '1 Liter')).toBe(3);
		expect(packsToBuy('Milch', '1,5 l', '1 Liter')).toBe(2);
		expect(packsToBuy('Eier', '10', '10 Stück')).toBe(1);
		expect(packsToBuy('Bananen', '2', '5 Stück')).toBe(1);
		expect(packsToBuy('Bananen', '3x', '5 Stück')).toBe(1);
		expect(packsToBuy('Kaffee', '2 Packungen', '500 g')).toBe(2);
		expect(packsToBuy('Wasser', '2 Kisten', '1,5 l')).toBe(12);
		expect(packsToBuy('Wasser', '30 Kisten', '1,5 l')).toBe(20);
		expect(packsToBuy('Brot', null, '750 g')).toBe(1);
		expect(packsToBuy('Brot', 'etwas', '750 g')).toBe(1);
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
