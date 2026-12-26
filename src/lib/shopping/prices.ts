/**
 * Preise für die Einkaufsliste: Angebot → selbst bezahlter Preis → typischer
 * Preis (grobe Discounter-Preise, „ca.“). Alles in Cent, umgerechnet auf die
 * Menge auf der Liste. Reine Logik, im Browser und auf dem Server nutzbar.
 */
import { amount, type Amount } from './amount.js';
import { fold, itemWords } from './offers.js';

/** Typischer Preis: Wörter, Preis in Cent für eine Packung, Packungsgröße, Gewicht je Stück */
type Typical = { words: string[]; cents: number; pack: string; each?: number };

/**
 * Grobe Preise (Discounter, Ende 2025). Genauer wird es mit eigenen Preisen
 * (Artikel bearbeiten) und den Angeboten aus der Nähe.
 */
const TABLE: [string, number, string, number?][] = [
	// Milchprodukte & Eier
	['milch', 109, '1 l'],
	['hafermilch', 149, '1 l'],
	['butter', 179, '250 g'],
	['margarine', 129, '500 g'],
	['eier', 299, '10 Stück'],
	['joghurt', 99, '500 g'],
	['quark', 129, '500 g'],
	['sahne', 109, '200 g'],
	['schmand', 89, '200 g'],
	['creme fraiche', 109, '200 g'],
	['frischkaese', 109, '200 g'],
	['kaese', 229, '300 g'],
	['mozzarella', 89, '125 g'],
	['parmesan', 299, '150 g'],
	['feta', 149, '200 g'],
	['schafskaese', 149, '200 g'],
	['pudding', 149, '4 Stück'],
	// Brot & Backen
	['brot', 229, '1 Stück'],
	['broetchen', 29, '1 Stück'],
	['toast', 129, '500 g'],
	['toastbrot', 129, '500 g'],
	['mehl', 69, '1 kg'],
	['zucker', 99, '1 kg'],
	['puderzucker', 99, '250 g'],
	['backpulver', 49, '1 Pck.'],
	['vanillezucker', 39, '1 Pck.'],
	['hefe', 19, '1 Stück'],
	['salz', 39, '500 g'],
	// Trockenes
	['reis', 149, '1 kg'],
	['nudeln', 99, '500 g'],
	['spaghetti', 99, '500 g'],
	['pasta', 99, '500 g'],
	['penne', 99, '500 g'],
	['gnocchi', 129, '500 g'],
	['tortellini', 199, '400 g'],
	['lasagneplatten', 129, '500 g'],
	['couscous', 149, '500 g'],
	['linsen', 149, '500 g'],
	['haferflocken', 79, '500 g'],
	['muesli', 229, '750 g'],
	['cornflakes', 179, '500 g'],
	['kaffee', 599, '500 g'],
	['tee', 149, '1 Pck.'],
	['kakao', 249, '400 g'],
	['honig', 349, '500 g'],
	['marmelade', 149, '450 g'],
	['konfituere', 149, '450 g'],
	['nutella', 349, '450 g'],
	['erdnussbutter', 229, '350 g'],
	['mandeln', 299, '200 g'],
	['nuesse', 249, '200 g'],
	['rosinen', 129, '250 g'],
	['chips', 149, '175 g'],
	['schokolade', 129, '100 g'],
	['kekse', 129, '200 g'],
	['gummibaerchen', 119, '200 g'],
	// Öl, Soßen, Konserven
	['oel', 199, '1 l'],
	['olivenoel', 699, '750 ml'],
	['essig', 99, '750 ml'],
	['senf', 79, '200 ml'],
	['ketchup', 149, '500 ml'],
	['mayonnaise', 149, '500 ml'],
	['pesto', 149, '190 g'],
	['sojasauce', 199, '250 ml'],
	['bruehe', 129, '1 Pck.'],
	['tomatenmark', 59, '200 g'],
	['passierte tomaten', 69, '500 g'],
	['gehackte tomaten', 65, '400 g'],
	['mais', 89, '300 g'],
	['kidneybohnen', 79, '400 g'],
	['bohnen', 79, '400 g'],
	['kichererbsen', 89, '400 g'],
	['thunfisch', 149, '150 g'],
	['gewuerzgurken', 129, '670 g'],
	['sauerkraut', 99, '500 g'],
	// Fleisch & Fisch
	['hackfleisch', 399, '500 g'],
	['hack', 399, '500 g'],
	['haehnchen', 599, '500 g'],
	['haehnchenbrust', 599, '500 g'],
	['putenbrust', 649, '500 g'],
	['schnitzel', 499, '500 g'],
	['wuerstchen', 249, '400 g'],
	['bratwurst', 299, '400 g'],
	['salami', 169, '100 g'],
	['schinken', 149, '100 g'],
	['aufschnitt', 149, '100 g'],
	['speck', 179, '150 g'],
	['leberwurst', 129, '125 g'],
	['lachs', 399, '250 g'],
	['fischstaebchen', 249, '450 g'],
	['tofu', 179, '200 g'],
	// Obst & Gemüse
	['kartoffeln', 299, '2,5 kg', 150],
	['zwiebeln', 129, '1 kg', 100],
	['knoblauch', 59, '1 Stück'],
	['karotten', 99, '1 kg', 100],
	['moehren', 99, '1 kg', 100],
	['tomaten', 299, '1 kg', 80],
	['gurke', 69, '1 Stück'],
	['paprika', 79, '1 Stück'],
	['zucchini', 79, '1 Stück'],
	['aubergine', 99, '1 Stück'],
	['brokkoli', 149, '1 Stück'],
	['blumenkohl', 199, '1 Stück'],
	['salat', 99, '1 Stück'],
	['spinat', 129, '450 g'],
	['champignons', 149, '400 g'],
	['pilze', 149, '400 g'],
	['lauch', 79, '1 Stück'],
	['porree', 79, '1 Stück'],
	['kuerbis', 199, '1 Stück'],
	['avocado', 99, '1 Stück'],
	['ingwer', 59, '100 g'],
	['zitronen', 129, '500 g', 100],
	['aepfel', 229, '1 kg', 180],
	['apfel', 229, '1 kg', 180],
	['bananen', 139, '1 kg', 180],
	['banane', 139, '1 kg', 180],
	['birnen', 249, '1 kg', 180],
	['orangen', 199, '1,5 kg', 200],
	['mandarinen', 199, '1 kg', 80],
	['trauben', 249, '500 g'],
	['erdbeeren', 249, '500 g'],
	['heidelbeeren', 199, '250 g'],
	['kiwi', 35, '1 Stück'],
	['petersilie', 99, '1 Bund'],
	['schnittlauch', 99, '1 Bund'],
	['basilikum', 149, '1 Stück'],
	// Tiefkühl
	['pizza', 199, '1 Stück'],
	['pommes', 179, '1 kg'],
	['tiefkuehlgemuese', 149, '750 g'],
	['eiscreme', 249, '1 l'],
	// Getränke
	['wasser', 25, '1,5 l'],
	['mineralwasser', 25, '1,5 l'],
	['saft', 149, '1 l'],
	['apfelsaft', 149, '1 l'],
	['orangensaft', 179, '1 l'],
	['cola', 139, '1,5 l'],
	['limo', 99, '1,5 l'],
	['bier', 79, '500 ml'],
	['wein', 399, '750 ml'],
	// Haushalt & Drogerie
	['toilettenpapier', 349, '1 Pck.'],
	['klopapier', 349, '1 Pck.'],
	['kuechenrolle', 199, '1 Pck.'],
	['taschentuecher', 129, '1 Pck.'],
	['spuelmittel', 89, '1 Stück'],
	['spuelmaschinentabs', 399, '1 Pck.'],
	['tabs', 399, '1 Pck.'],
	['waschmittel', 499, '1 Pck.'],
	['weichspueler', 149, '1 Stück'],
	['muellbeutel', 149, '1 Pck.'],
	['alufolie', 149, '1 Stück'],
	['backpapier', 129, '1 Stück'],
	['zahnpasta', 89, '1 Stück'],
	['zahnbuersten', 199, '1 Pck.'],
	['shampoo', 149, '1 Stück'],
	['duschgel', 89, '1 Stück'],
	['deo', 145, '1 Stück'],
	['seife', 99, '1 Stück'],
	['windeln', 599, '1 Pck.'],
	['feuchttuecher', 99, '1 Pck.'],
	['katzenfutter', 49, '100 g'],
	['hundefutter', 199, '800 g']
];

/** Längere (genauere) Einträge zuerst: „passierte Tomaten“ vor „Tomaten“ */
const TYPICAL: Typical[] = TABLE.map(([words, cents, pack, each]) => ({
	words: fold(words).split(' '),
	cents,
	pack,
	each
})).sort((a, b) => b.words.join(' ').length - a.words.join(' ').length);

/** Passt ein Tabellenwort zu einem Wort des Artikels („Vollmilch“ endet auf „milch“)? */
function wordFits(itemWord: string, tableWord: string) {
	return itemWord === tableWord || (tableWord.length >= 4 && itemWord.endsWith(tableWord));
}

export function typicalPrice(name: string): Typical | null {
	const words = itemWords(name);
	if (!words.length) return null;
	return TYPICAL.find((t) => t.words.every((tw) => words.some((w) => wordFits(w, tw)))) ?? null;
}

/** Flaschen in einer Kiste: 6 × 1,5 l, 20 × 0,5 l, sonst 12 */
function crateSize(pack: Amount): number {
	if (pack.kind !== 'volume') return 1;
	if (pack.value >= 1500) return 6;
	if (pack.value <= 500) return 20;
	return 12;
}

const measured = (a: Amount) => a.kind === 'mass' || a.kind === 'volume';

/** Wie viele Packungen (`p`) sind die gewünschte Menge (`w`)? */
function packsFor(w: Amount, p: Amount, opts: { each?: number; unit?: string | null }): number {
	if (w.kind === 'packs') {
		if (p.kind === 'packs') return w.value / p.value;
		return w.value * (w.crate ? crateSize(p) : 1);
	}
	if (w.kind === p.kind) return w.value / p.value;
	// Gramm und Milliliter: bei Lebensmitteln ungefähr gleich (Sahne 200 ml ≈ 200 g)
	if (measured(w) && measured(p)) return w.value / p.value;
	if (p.kind === 'packs') return w.kind === 'count' ? w.value / p.value : 1;
	if (w.kind === 'count') {
		// Obst und Gemüse: Stück über das Gewicht eines Stücks
		if (opts.each && p.kind === 'mass') return (w.value * opts.each) / p.value;
		// „2“ Milch heißt 2 × die übliche Menge (1 l), auch wenn die Packung 6 × 1 l hat
		const unit = amount(opts.unit ?? null);
		if (unit && measured(unit) && measured(p)) return (w.value * unit.value) / p.value;
		return w.value;
	}
	if (w.kind === 'mass' && p.kind === 'count' && opts.each) return w.value / opts.each / p.value;
	return 1;
}

/**
 * Preis für die gewünschte Menge, ausgehend vom Preis einer Packung.
 * `each`: Gewicht eines Stücks in g (Obst/Gemüse), um Stück und kg umzurechnen.
 * `unit`: übliche Menge eines Artikels („1 l“ Milch) – damit wird eine bloße Zahl gerechnet.
 */
export function scalePrice(
	cents: number,
	pack: string | null,
	want: string | null,
	opts: { each?: number; unit?: string | null } = {}
): number {
	const w = amount(want);
	if (!w) return cents;
	const p = amount(pack) ?? { kind: 'count', value: 1 };
	return Math.max(1, Math.round(cents * packsFor(w, p, opts)));
}

/**
 * Wie viele ganze Packungen für die gewünschte Menge? (Bei Picnic gibt es nur ganze.)
 * Ohne erkennbare Menge: eine; höchstens `max`.
 */
export function packsToBuy(
	name: string,
	quantity: string | null,
	pack: string | null,
	max = 20
): number {
	const w = amount(quantity);
	if (!w) return 1;
	const typical = typicalPrice(name);
	const p = amount(pack) ?? { kind: 'count', value: 1 };
	const packs = packsFor(w, p, { each: typical?.each, unit: typical?.pack ?? null });
	// Kleine Rundungsfehler nicht zu einer Packung mehr werden lassen
	return Math.min(max, Math.max(1, Math.ceil(packs - 1e-6)));
}

export type PriceSource = 'picnic' | 'offer' | 'own' | 'typical';

export type ItemPrice = {
	cents: number;
	source: PriceSource;
	/** Eigener Preis (für das Bearbeiten-Feld), Cent für `ownQuantity` */
	ownCents: number | null;
	/** Ein Angebot aus der Nähe für dieselbe Menge (eigener Eintrag, nicht der Preis) */
	offerCents: number | null;
};

/**
 * Preis eines Artikels der Liste: übernommenes Angebot → Picnic → Angebot → eigener Preis →
 * typischer Preis. Mit Picnic bleibt ein Angebot aus der Nähe ein eigener Eintrag
 * (`offerCents`) und wird nicht zum Preis.
 */
export function priceItem(
	item: { name: string; quantity: string | null },
	known: {
		/** Das Picnic-Produkt (gemerkte Wahl oder bester Treffer), Preis für `pack` */
		picnic?: { cents: number; pack: string | null } | null;
		offer?: { price: number; pack: string | null } | null;
		/** Aus den Angeboten übernommen (am Artikel gespeichert), Preis für `pack` */
		taken?: { cents: number; pack: string | null } | null;
		own?: { cents: number; quantity: string | null } | null;
	}
): ItemPrice | null {
	const ownCents = known.own?.cents ?? null;
	const typical = typicalPrice(item.name);
	const opts = { each: typical?.each, unit: typical?.pack ?? null };
	// Ohne Menge auf der Liste: die übliche Menge (12 × 1 l Milch im Angebot → 1 l)
	const offerCents = known.offer
		? scalePrice(known.offer.price, known.offer.pack, item.quantity ?? typical?.pack ?? null, opts)
		: null;
	const base = { ownCents, offerCents };
	if (known.taken) {
		// Ohne gemerkte Packungsgröße (ältere Einträge): der Preis, wie übernommen
		const { pack } = known.taken;
		return {
			cents: pack
				? scalePrice(known.taken.cents, pack, item.quantity ?? typical?.pack ?? pack, opts)
				: known.taken.cents,
			source: 'offer',
			...base,
			offerCents: null
		};
	}
	if (known.picnic) {
		const packs = packsToBuy(item.name, item.quantity, known.picnic.pack);
		return { cents: known.picnic.cents * packs, source: 'picnic', ...base };
	}
	if (known.offer && offerCents !== null) {
		return { cents: offerCents, source: 'offer', ...base, offerCents: null };
	}
	if (known.own) {
		return {
			cents: scalePrice(known.own.cents, known.own.quantity, item.quantity, opts),
			source: 'own',
			...base
		};
	}
	if (typical) {
		return {
			cents: scalePrice(typical.cents, typical.pack, item.quantity, opts),
			source: 'typical',
			...base
		};
	}
	return null;
}

/** Summe der offenen Artikel und wie verlässlich sie ist */
export function priceTotal(prices: (ItemPrice | null)[]) {
	let cents = 0;
	let estimated = 0;
	let unknown = 0;
	let offers = 0;
	let picnic = 0;
	/** So viel günstiger mit den Angeboten aus der Nähe (nur wo sie billiger sind) */
	let savings = 0;
	for (const p of prices) {
		if (!p) {
			unknown++;
			continue;
		}
		cents += p.cents;
		if (p.source === 'typical') estimated++;
		if (p.source === 'offer') offers++;
		if (p.source === 'picnic') picnic++;
		if (p.offerCents !== null && p.offerCents < p.cents) savings += p.cents - p.offerCents;
	}
	return { cents, estimated, unknown, offers, picnic, savings, count: prices.length };
}

/** „1,49“, „1.49 €“, „2“ → Cent; leer → null; Unsinn → NaN */
export function parsePrice(text: string): number | null {
	const t = text.trim().replace(/\s*€$/, '').replace(/\s/g, '');
	if (!t) return null;
	if (!/^\d{1,4}([.,]\d{1,2})?$/.test(t)) return Number.NaN;
	return Math.round(Number(t.replace(',', '.')) * 100);
}
