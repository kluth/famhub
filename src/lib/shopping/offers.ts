/**
 * Angebote zu Artikeln der Einkaufsliste finden. Reine Logik, im Browser und
 * auf dem Server nutzbar; die Angebote selbst kommen von marktguru.
 */

import { amount } from './amount.js';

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

/** Aussagekräftige Wörter eines Produktnamens (ohne Zahlen, Prozente, Kürzel) */
function tokens(text: string | null): string[] {
	return fold(text ?? '')
		.split(' ')
		.filter((t) => t.length >= 2 && !/^\d/.test(t))
		.map(stem);
}

function fits(token: string, word: string) {
	const s = stem(word);
	return token === s || (s.length >= 4 && token.endsWith(s));
}

/**
 * Wie gut passt das Angebot zum Artikel? Deutsche Wörter tragen ihre
 * Bedeutung am Ende: „Vollmilch“ ist Milch, „Milchschokolade“ und
 * „Schoko-Milch-Riegel“ sind es nicht.
 * - 2: Das letzte Wort des Produkts passt (und alle Wörter des Artikels stehen da)
 * - 1: Die Kategorie passt (Kerrygold „Extra“ in „Butter“)
 * - 0: passt nicht
 */
export function matchScore(
	words: string[],
	offer: Pick<OfferLike, 'name' | 'brand' | 'category'>
): number {
	if (!words.length) return 0;
	const name = tokens(offer.name);
	const all = [...name, ...tokens(offer.brand)];
	const head = name.at(-1);
	const core = words.at(-1) as string;
	if (head && fits(head, core) && words.every((w) => all.some((t) => fits(t, w)))) return 2;
	// Kategorien wie „Sahne, Schmand und Crème fraîche“: je Teil zählt das letzte Wort,
	// „Eier-Teigwaren“ sind also Teigwaren und keine Eier
	const parts = (offer.category ?? '').split(/,|&|\bund\b/i).map(tokens);
	const category = parts.flat();
	if (
		parts.some((part) => part.length > 0 && fits(part.at(-1) as string, core)) &&
		words.slice(0, -1).every((w) => [...all, ...category].some((t) => fits(t, w)))
	) {
		return 1;
	}
	return 0;
}

/**
 * Preis je kg/l (bzw. je Stück oder Packung), um verschieden große Packungen zu vergleichen:
 * 1 l Milch für 0,99 € schlägt 0,4 l Milchgetränk für 0,79 €, und „6 x 1,5 l“ zählt als 9 l.
 */
export function unitPrice(offer: Pick<OfferLike, 'price' | 'pack'>): number {
	const a = amount(offer.pack);
	if (!a) return offer.price;
	return a.kind === 'mass' || a.kind === 'volume'
		? (offer.price / a.value) * 1000
		: offer.price / a.value;
}

/** Passt das Angebot überhaupt zum Artikel? */
export function offerMatches(
	words: string[],
	offer: Pick<OfferLike, 'name' | 'brand' | 'category'>
): boolean {
	return matchScore(words, offer) > 0;
}

/** Wie matchScore, aber auch über andere Namen des Artikels („Tempos“ → Taschentücher) */
export function aliasScore(
	name: string,
	aliases: string[],
	offer: Pick<OfferLike, 'name' | 'brand' | 'category'>
): number {
	return Math.max(0, ...[name, ...aliases].map((n) => matchScore(itemWords(n), offer)));
}

/** Passt das Angebot zum Artikel oder einem seiner anderen Namen? */
export function offerFits(
	name: string,
	aliases: string[],
	offer: Pick<OfferLike, 'name' | 'brand' | 'category'>
): boolean {
	return aliasScore(name, aliases, offer) > 0;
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
	opts: { day: string; retailers: string[]; aliases?: string[] }
): T | null {
	const aliases = opts.aliases ?? [];
	let best: T | null = null;
	let bestScore = 0;
	// Bessere Übereinstimmung zuerst, dann der günstigste Preis je kg/l
	for (const o of relevantOffers(offers, opts)) {
		const score = aliasScore(name, aliases, o);
		if (
			score > bestScore ||
			(score > 0 && score === bestScore && best && unitPrice(o) < unitPrice(best))
		) {
			best = o;
			bestScore = score;
		}
	}
	return best;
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
