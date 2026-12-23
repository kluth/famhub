/**
 * Flaschenpost: reine Hilfen für Server und Oberfläche – Artikel aus dem Shop-Katalog lesen,
 * passende Unterkategorien und Treffer zur Einkaufsliste finden, Summen mit Pfand,
 * Mindestbestellwert und Liefergebühr rechnen.
 *
 * Der Katalog (commercetools-Format) ist ohne Konto lesbar. Den Warenkorb schützt Flaschenpost
 * mit Login per Cloudflare Turnstile und einem eigenen Gateway-Schlüssel – deshalb füllt FamHub
 * ihn nicht, sondern erstellt einen Bestellzettel mit Links in den Shop.
 */

export const FLASCHENPOST_SHOP = 'https://www.flaschenpost.de';
/** Nur Bilder von hier zeigen (so steht es auch in der Content-Security-Policy) */
export const FP_IMAGE_HOST = 'https://img2.flaschenpost.de/';
/** Höchstens so viele Treffer je Artikel zur Auswahl */
export const FP_OPTIONS = 6;
/** Höchstens so viele Unterkategorien je Artikel durchsuchen (schont den Shop) */
export const FP_MAX_SUBCATEGORIES = 3;
export const FP_MAX_COUNT = 20;

/** Eine kaufbare Variante, z. B. „Gerolsteiner Sprudel · 12 x 1L (PET)“ */
export type FpProduct = {
	/** Artikelnummer im Shop (gilt für alle Gebinde eines Produkts) */
	key: string;
	/** Nummer der Variante (Gebinde) */
	sku: string;
	name: string;
	brand: string | null;
	/** „12 x 1L (PET)“, „500 g“ */
	packaging: string | null;
	priceCents: number;
	/** Streichpreis, falls reduziert */
	regularCents: number | null;
	/** Pfand je Kiste bzw. Einheit (inkl. Flaschen) */
	depositCents: number;
	/** „(0,83 €/L)“ */
	unitPrice: string | null;
	available: boolean;
	/** „Bald wieder da!“ */
	note: string | null;
	imageUrl: string | null;
	url: string;
};

/** Lieferbedingungen für eine Postleitzahl */
export type FpTerms = {
	zip: string;
	city: string | null;
	warehouseId: number;
	minimumCents: number;
	/** Gebührenstufen: unter `below` Cent Warenwert kostet die Lieferung `feeCents` */
	fees: { below: number; feeCents: number }[];
};

export type FpCategory = { id: string; name: string; parent: string };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const de = (v: unknown): string | null => {
	if (typeof v === 'string') return v;
	if (isObj(v) && typeof v['de-DE'] === 'string') return v['de-DE'];
	if (isObj(v) && typeof v.de === 'string') return v.de;
	return null;
};
const cents = (v: unknown): number | null =>
	isObj(v) && typeof v.centAmount === 'number' ? v.centAmount : null;
const euroToCents = (v: unknown): number | null =>
	typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) : null;

/** Antwort von /api/zipcode/{plz}; ohne Lager wird die PLZ nicht beliefert */
export function parseTerms(zip: string, body: unknown): FpTerms | null {
	if (!isObj(body) || typeof body.warehouseId !== 'number') return null;
	const fees: FpTerms['fees'] = [];
	const fee1 = euroToCents(body.deliveryFee);
	const limit1 = euroToCents(body.deliveryFeeReleaseLimit);
	const fee2 = euroToCents(body.deliveryFee2);
	const limit2 = euroToCents(body.deliveryFeeReleaseLimit2);
	if (body.hasDeliveryFee !== false && fee1 && limit1) {
		fees.push({ below: limit1, feeCents: fee1 });
		if (fee2 && limit2 && limit2 > limit1) fees.push({ below: limit2, feeCents: fee2 });
	}
	return {
		zip,
		city: typeof body.cityName === 'string' ? body.cityName : null,
		warehouseId: body.warehouseId,
		minimumCents: euroToCents(body.minimumOrderValue) ?? 0,
		fees
	};
}

/** Unterkategorien aus dem Kategoriebaum (Name samt Oberkategorie) */
export function parseCategories(body: unknown): FpCategory[] {
	if (!Array.isArray(body)) return [];
	const out: FpCategory[] = [];
	for (const top of body) {
		if (!isObj(top)) continue;
		const parent = de(top.name) ?? '';
		const children = Array.isArray(top.children) ? top.children : [];
		for (const c of children) {
			if (!isObj(c) || typeof c.externalId !== 'string') continue;
			out.push({ id: c.externalId, name: de(c.name) ?? '', parent });
		}
	}
	return out;
}

function attr(attrs: unknown, name: string): unknown {
	if (!Array.isArray(attrs)) return undefined;
	const hit = attrs.find((a) => isObj(a) && a.name === name) as Obj | undefined;
	return hit?.value;
}

/** Alle Gebinde aller Produkte einer Katalog-Antwort */
export function parseProducts(body: unknown): FpProduct[] {
	if (!Array.isArray(body)) return [];
	const out: FpProduct[] = [];
	for (const p of body) {
		if (!isObj(p) || typeof p.key !== 'string') continue;
		const name = de(p.name);
		if (!name) continue;
		const cats = Array.isArray(p.categories) ? p.categories : [];
		const brandCat = cats
			.map((c) => (isObj(c) && isObj(c.obj) ? c.obj : null))
			.find(
				(o) =>
					o && isObj(o.custom) && isObj(o.custom.type) && o.custom.type.key === 'fp-category-brand'
			);
		const brand = brandCat ? de(brandCat.name) : null;
		const brandSlug = brandCat ? de(brandCat.slug) : null;
		const slug = de(p.slug);
		const url =
			brandSlug && slug ? `${FLASCHENPOST_SHOP}/p/${brandSlug}/${slug}` : FLASCHENPOST_SHOP;
		const variants: unknown[] = [
			p.masterVariant,
			...(Array.isArray(p.variants) ? (p.variants as unknown[]) : [])
		];
		for (const v of variants) {
			if (!isObj(v) || typeof v.sku !== 'string') continue;
			const price = isObj(v.price) ? v.price : null;
			const priceCents = price ? cents(price.value) : null;
			if (priceCents === null) continue;
			const fields =
				price && isObj(price.custom) && isObj(price.custom.fields) ? price.custom.fields : {};
			const regular = cents(fields.RegularPrice);
			const images = Array.isArray(v.images) ? v.images : [];
			const first = images.find((i) => isObj(i) && typeof i.url === 'string') as Obj | undefined;
			const imageUrl =
				first && typeof first.url === 'string' && first.url.startsWith(FP_IMAGE_HOST)
					? first.url
					: null;
			const note = attr(v.attributes, 'DeliveryStateInfo');
			const available = attr(v.attributes, 'IsAvailable') !== false;
			out.push({
				key: p.key,
				sku: v.sku,
				name,
				brand,
				packaging: (attr(v.attributes, 'ArticleDescription') as string | undefined) ?? null,
				priceCents,
				regularCents: regular && regular > priceCents ? regular : null,
				depositCents: cents(attr(v.attributes, 'DepositOverall')) ?? 0,
				unitPrice: typeof fields.PricePerUnitText === 'string' ? fields.PricePerUnitText : null,
				available,
				note: !available && typeof note === 'string' ? note : null,
				imageUrl,
				url
			});
		}
	}
	return out;
}

/** Kleinbuchstaben, ohne Umlaute und Satzzeichen – für den Namensvergleich */
export function fold(text: string): string {
	return text
		.toLocaleLowerCase('de-DE')
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

/** Wortstamm grob: Plural- und Beugungsendungen ab („Säfte“ → „saeft“, „Eier“ → „eier“) */
function stem(word: string): string {
	return word.length > 4 ? word.replace(/(en|er|e|n|s)$/, '') : word;
}

function words(text: string): string[] {
	return fold(text)
		.split(' ')
		.filter((w) => w.length > 1 && !/^\d+$/.test(w));
}

/**
 * Alltagswörter → Unterkategorie (Teil des Namens im Shop). Der Rest läuft über den Namen der
 * Unterkategorie selbst („Milch“, „Kaffee“, „Cola“).
 */
const SYNONYMS: Record<string, string[]> = {
	wasser: ['spritzig', 'medium', 'still'],
	sprudel: ['spritzig', 'medium'],
	mineralwasser: ['spritzig', 'medium', 'still'],
	sprudelwasser: ['spritzig'],
	stilles: ['still'],
	pils: ['pils'],
	bier: ['pils', 'helles', 'alkoholfrei'],
	radler: ['radler'],
	weizen: ['weizen'],
	limo: ['limonade'],
	fanta: ['limonade'],
	sprite: ['limonade'],
	spezi: ['cola mix'],
	schorle: ['schorle'],
	apfelschorle: ['schorle'],
	saft: ['saft'],
	orangensaft: ['saft'],
	apfelsaft: ['saft'],
	eistee: ['eistee'],
	sekt: ['sekt'],
	rotwein: ['rotwein'],
	weisswein: ['weisswein'],
	wein: ['rotwein', 'weisswein'],
	klopapier: ['papier'],
	toilettenpapier: ['papier'],
	kuechenrolle: ['papier'],
	spuelmittel: ['spuelen'],
	waschmittel: ['waschen'],
	joghurt: ['joghurt'],
	brot: ['brot'],
	broetchen: ['broetchen'],
	banane: ['obst'],
	apfel: ['obst'],
	aepfel: ['obst'],
	birne: ['obst'],
	trauben: ['obst'],
	orangen: ['obst'],
	zitrone: ['obst'],
	tomate: ['gemuese'],
	gurke: ['gemuese'],
	paprika: ['gemuese'],
	kartoffel: ['gemuese'],
	zwiebel: ['gemuese'],
	moehre: ['gemuese'],
	karotte: ['gemuese']
};

const SYNONYM_STEMS = new Map(Object.entries(SYNONYMS).map(([k, v]) => [stem(k), v]));
const synonyms = (word: string): string[] => SYNONYMS[word] ?? SYNONYM_STEMS.get(stem(word)) ?? [];

/** In welchen Unterkategorien suchen wir nach diesem Artikel? Die besten zuerst. */
export function subcategoriesFor(itemName: string, categories: FpCategory[]): string[] {
	const tokens = words(itemName);
	if (!tokens.length) return [];
	const scored = new Map<string, number>();
	const bump = (id: string, by: number) => scored.set(id, (scored.get(id) ?? 0) + by);
	for (const c of categories) {
		const sub = fold(c.name);
		const parent = fold(c.parent);
		const subWords = sub.split(' ').filter((w) => w.length > 2);
		for (const t of tokens) {
			const s = stem(t);
			for (const hint of synonyms(t)) if (sub.includes(hint)) bump(c.id, 3);
			if (subWords.some((w) => stem(w) === s)) bump(c.id, 2);
			else if (s.length > 3 && subWords.some((w) => w.startsWith(s) || s.endsWith(stem(w))))
				bump(c.id, 1);
			else if (parent.split(' ').some((w) => w.length > 2 && stem(w) === s)) bump(c.id, 1);
		}
	}
	const ranked = [...scored.entries()].sort((a, b) => b[1] - a[1]);
	const best = ranked[0]?.[1] ?? 0;
	// Nur was fast so gut passt wie der beste Treffer: „Eier“ sucht nicht im Joghurt
	return ranked
		.filter(([, score]) => score >= best * 0.67)
		.slice(0, FP_MAX_SUBCATEGORIES)
		.map(([id]) => id);
}

/**
 * Wie gut passt ein Produkt zum Artikel? 0 = gar nicht. Marke und Name zählen, verfügbare
 * Gebinde stehen vorn.
 */
export function matchScore(
	itemName: string,
	product: Pick<FpProduct, 'name' | 'brand' | 'available'>
): number {
	const tokens = words(itemName).map(stem);
	if (!tokens.length) return 0;
	const hay = words(`${product.brand ?? ''} ${product.name}`).map(stem);
	let hits = 0;
	for (const t of tokens) {
		if (hay.some((h) => h === t || (t.length > 3 && (h.startsWith(t) || h.endsWith(t))))) hits++;
	}
	const score = hits / tokens.length;
	return score > 0 ? score + (product.available ? 0.01 : 0) : 0;
}

/** Wie viele Kisten/Packungen? Nur reine Stückzahlen zählen („2“, „3 Kisten“) */
export function fpCount(quantity: string | null): number {
	const m =
		/^\s*(\d{1,2})\s*(x|×|stk\.?|stück|kisten?|kästen|kasten|packungen?|pck\.?|flaschen?)?\s*$/i.exec(
			quantity ?? ''
		);
	if (!m) return 1;
	return Math.min(FP_MAX_COUNT, Math.max(1, Number(m[1])));
}

export type FpTotals = {
	goodsCents: number;
	depositCents: number;
	feeCents: number;
	totalCents: number;
	/** So viel fehlt noch bis zum Mindestbestellwert (0 = erreicht) */
	missingCents: number;
	/** Nächste Gebührenstufe: ab diesem Warenwert wird es günstiger */
	nextFee: { atCents: number; feeCents: number } | null;
};

/** Summe eines Bestellzettels; der Mindestbestellwert gilt für den Warenwert ohne Pfand */
export function totals(
	lines: { priceCents: number; depositCents: number; count: number }[],
	terms: FpTerms
): FpTotals {
	const goodsCents = lines.reduce((s, l) => s + l.priceCents * l.count, 0);
	const depositCents = lines.reduce((s, l) => s + l.depositCents * l.count, 0);
	const stage = terms.fees.find((f) => goodsCents < f.below);
	const feeCents = goodsCents > 0 && stage ? stage.feeCents : 0;
	const nextIdx = stage ? terms.fees.indexOf(stage) : -1;
	const nextFee =
		stage && goodsCents > 0
			? { atCents: stage.below, feeCents: terms.fees[nextIdx + 1]?.feeCents ?? 0 }
			: null;
	return {
		goodsCents,
		depositCents,
		feeCents,
		totalCents: goodsCents + depositCents + feeCents,
		missingCents: Math.max(0, terms.minimumCents - goodsCents),
		nextFee
	};
}

/** Gültige deutsche Postleitzahl? */
export function isZip(value: string): boolean {
	return /^\d{5}$/.test(value);
}
