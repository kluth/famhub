/**
 * Angebote zu Artikeln der Einkaufsliste finden. Reine Logik, im Browser und
 * auf dem Server nutzbar; die Angebote selbst kommen von marktguru.
 */

/** Was die Oberfläche von einem Angebot braucht (ohne Server-Typen) */
export type OfferLike = {
	id: string;
	name: string;
	brand: string | null;
	retailer: string;
	retailerKey: string;
	price: number;
	oldPrice: number | null;
	basePrice: string | null;
	size: string | null;
	/** Gesamtmenge zum Umrechnen, z. B. „500 g“ oder „9 l“ */
	pack: string | null;
	description: string | null;
	category: string | null;
	validFrom: string | null;
	validTo: string | null;
	image: string | null;
	url: string;
};

/** Kleinschreibung, Umlaute ausgeschrieben, nur Buchstaben und Ziffern */
export function fold(text: string): string {
	return text
		.toLocaleLowerCase('de-DE')
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

/** Grob auf den Wortstamm: Mehrzahl- und Beugungsendungen weg („Tomaten“ ~ „Tomate“) */
function stem(word: string): string {
	if (word.length <= 4) return word;
	return word.replace(/(en|er|n|e|s)$/, '');
}

/** Wörter ohne Aussagekraft für die Suche */
const STOP = new Set([
	'und',
	'oder',
	'mit',
	'ohne',
	'fuer',
	'vom',
	'von',
	'der',
	'die',
	'das',
	'bio',
	'frisch',
	'frische',
	'frischer',
	'packung',
	'packungen',
	'pack',
	'stueck',
	'stk'
]);

/** Suchwörter eines Artikels: „Bio-Eier (Freiland)“ → [„eier“, „freiland“] */
export function itemWords(name: string): string[] {
	return fold(name.replace(/\(.*?\)/g, ' $& '))
		.split(' ')
		.filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w));
}

/** Suchbegriff für marktguru: die ersten (aussagekräftigen) Wörter des Artikels */
export function searchTerm(name: string): string | null {
	const words = itemWords(name).slice(0, 3);
	return words.length ? words.join(' ') : null;
}

/**
 * Passt das Angebot zum Artikel? Jedes Suchwort muss im Produktnamen oder in
 * der Marke stecken – als eigenes Wort oder als Ende eines zusammengesetzten
 * („Milch“ passt zu „Vollmilch“, aber nicht zu „Milchschokolade“).
 */
export function offerMatches(words: string[], offer: Pick<OfferLike, 'name' | 'brand'>): boolean {
	if (!words.length) return false;
	const tokens = fold(`${offer.name} ${offer.brand ?? ''}`)
		.split(' ')
		.filter(Boolean)
		.map(stem);
	return words.every((w) => {
		const s = stem(w);
		return tokens.some((t) => t === s || (s.length >= 4 && t.endsWith(s)));
	});
}

/** Läuft das Angebot an diesem Tag (yyyy-mm-dd, Ortszeit der Familie)? */
export function offerValidOn(offer: Pick<OfferLike, 'validFrom' | 'validTo'>, day: string) {
	const from = offer.validFrom?.slice(0, 10);
	const to = offer.validTo?.slice(0, 10);
	// marktguru speichert das Ende als Mitternacht UTC des Folgetags; tageweise genügt
	return (!from || from <= day) && (!to || to >= day);
}

/** Gültige Angebote aus den gewählten Märkten, günstigste zuerst */
export function relevantOffers<T extends OfferLike>(
	offers: T[],
	opts: { day: string; retailers: string[] }
): T[] {
	const allowed = new Set(opts.retailers);
	return offers
		.filter((o) => offerValidOn(o, opts.day))
		.filter((o) => !allowed.size || allowed.has(o.retailerKey))
		.sort((a, b) => a.price - b.price);
}

/** Das günstigste passende Angebot für einen Artikel */
export function bestOffer<T extends OfferLike>(
	name: string,
	offers: T[],
	opts: { day: string; retailers: string[] }
): T | null {
	const words = itemWords(name);
	return relevantOffers(offers, opts).find((o) => offerMatches(words, o)) ?? null;
}

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

/** 149 → „1,49 €“ */
export function formatCents(cents: number): string {
	return euro.format(cents / 100);
}

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** Letzter Angebotstag kurz: „bis Sa“ (diese Woche) oder „bis 3.1.“ */
export function validUntil(validTo: string | null, today: string): string | null {
	if (!validTo) return null;
	const day = validTo.slice(0, 10);
	const end = new Date(`${day}T12:00:00Z`);
	const start = new Date(`${today}T12:00:00Z`);
	const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);
	if (days < 0) return null;
	if (days === 0) return 'nur heute';
	if (days < 7) return `bis ${WEEKDAYS[end.getUTCDay()]}`;
	return `bis ${end.getUTCDate()}.${end.getUTCMonth() + 1}.`;
}
