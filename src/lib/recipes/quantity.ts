/**
 * Mengen in Rezepten: erkennen („1 ½ cups“, „200g“, „2 EL“), auf Portionen umrechnen,
 * in deutsche und metrische Einheiten bringen und für die Einkaufsliste zusammenrechnen.
 * Reine Logik, im Browser und auf dem Server nutzbar.
 */
import { translateIngredient } from './translate.js';

export type Ingredient = {
	/** Menge für die Portionen des Rezepts; null = „nach Geschmack“ o. Ä. */
	amount: number | null;
	/** Deutsche Einheit (g, ml, EL, Zehe …); null = Stück */
	unit: string | null;
	name: string;
	/** Zusatz wie „gehackt“ oder „nach Geschmack“ */
	note: string | null;
};

type UnitDef = { unit: string | null; factor: number };

/** Eingegebene Einheit → deutsche Einheit mit Umrechnungsfaktor */
const UNITS: [string[], UnitDef][] = [
	[['g', 'gr', 'gramm', 'gram', 'grams'], { unit: 'g', factor: 1 }],
	[['kg', 'kilo', 'kilogramm', 'kilogram', 'kilograms'], { unit: 'kg', factor: 1 }],
	[['mg'], { unit: 'g', factor: 0.001 }],
	[['ml', 'milliliter', 'millilitre', 'milliliters'], { unit: 'ml', factor: 1 }],
	[['cl'], { unit: 'ml', factor: 10 }],
	[['dl'], { unit: 'ml', factor: 100 }],
	[['l', 'liter', 'litre', 'liters', 'litres', 'ltr'], { unit: 'l', factor: 1 }],
	[
		['el', 'essl', 'esslöffel', 'tbsp', 'tbsps', 'tbs', 'tblsp', 'tablespoon', 'tablespoons'],
		{ unit: 'EL', factor: 1 }
	],
	[['tl', 'teel', 'teelöffel', 'tsp', 'tsps', 'teaspoon', 'teaspoons'], { unit: 'TL', factor: 1 }],
	[['prise', 'prisen', 'pinch', 'pinches'], { unit: 'Prise', factor: 1 }],
	[['msp', 'messerspitze', 'messerspitzen'], { unit: 'Msp.', factor: 1 }],
	[
		['stk', 'stück', 'piece', 'pieces', 'pc', 'pcs', 'serving', 'servings'],
		{ unit: null, factor: 1 }
	],
	[['zehe', 'zehen', 'clove', 'cloves'], { unit: 'Zehe', factor: 1 }],
	[['dose', 'dosen', 'can', 'cans', 'tin', 'tins'], { unit: 'Dose', factor: 1 }],
	[
		[
			'pck',
			'päckchen',
			'packung',
			'packungen',
			'pkg',
			'package',
			'packages',
			'packet',
			'packets',
			'pack'
		],
		{ unit: 'Pck.', factor: 1 }
	],
	[['bund', 'bunch', 'bunches'], { unit: 'Bund', factor: 1 }],
	[['becher'], { unit: 'Becher', factor: 1 }],
	[['tasse', 'tassen'], { unit: 'Tasse', factor: 1 }],
	[['scheibe', 'scheiben', 'slice', 'slices'], { unit: 'Scheibe', factor: 1 }],
	[['glas', 'gläser', 'jar', 'jars'], { unit: 'Glas', factor: 1 }],
	[['würfel'], { unit: 'Würfel', factor: 1 }],
	[['blatt', 'blätter', 'leaf', 'leaves'], { unit: 'Blatt', factor: 1 }],
	[['handvoll', 'handful', 'handfuls'], { unit: 'Handvoll', factor: 1 }],
	[['zweig', 'zweige', 'sprig', 'sprigs'], { unit: 'Zweig', factor: 1 }],
	[['stange', 'stangen', 'stick', 'sticks', 'stalk', 'stalks'], { unit: 'Stange', factor: 1 }],
	[['kopf', 'köpfe', 'head', 'heads'], { unit: 'Kopf', factor: 1 }],
	[['schuss', 'dash', 'dashes'], { unit: 'Schuss', factor: 1 }],
	[['spritzer', 'splash'], { unit: 'Spritzer', factor: 1 }],
	[['oz', 'ounce', 'ounces'], { unit: 'g', factor: 28.35 }],
	[['lb', 'lbs', 'pound', 'pounds'], { unit: 'g', factor: 453.6 }],
	[['pint', 'pints'], { unit: 'ml', factor: 473 }],
	[['quart', 'quarts'], { unit: 'ml', factor: 946 }]
];
const UNIT_MAP = new Map(UNITS.flatMap(([names, def]) => names.map((n) => [n, def] as const)));
/** Tassen (US) werden zu ml – oder zu g, wenn die Zutat bekannt ist */
const CUP_WORDS = new Set(['cup', 'cups', 'c']);
const CUP_ML = 240;
const CUP_GRAMS: [RegExp, number][] = [
	[/mehl|flour/i, 125],
	[/puderzucker|icing|powdered sugar/i, 120],
	[/zucker|sugar/i, 200],
	[/butter/i, 227],
	[/reis|rice/i, 185],
	[/haferflocken|oats/i, 90],
	[/käse|cheese/i, 100],
	[/nüsse|nuts|mandeln|almonds|walnüsse|walnuts/i, 120],
	[/linsen|lentils/i, 190],
	[/kakao|cocoa/i, 100],
	[/semmelbrösel|breadcrumbs/i, 110]
];

const FRACTIONS: Record<string, number> = {
	'½': 0.5,
	'⅓': 1 / 3,
	'⅔': 2 / 3,
	'¼': 0.25,
	'¾': 0.75,
	'⅛': 0.125,
	'⅕': 0.2
};
const FRACTION_CHARS = Object.keys(FRACTIONS).join('');
const NUMBER = `(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?(?:\\s*[${FRACTION_CHARS}])?|[${FRACTION_CHARS}])`;
const AMOUNT = new RegExp(`^(${NUMBER})(?:\\s*(?:-|–|bis|to)\\s*(${NUMBER}))?\\s*`, 'i');

/** „1 1/2“, „1½“, „1,5“, „¾“ → Zahl */
export function parseNumber(text: string): number | null {
	const t = text.trim();
	let m = /^(\d+)\s+(\d+)\/(\d+)$/.exec(t);
	if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
	m = /^(\d+)\/(\d+)$/.exec(t);
	if (m) return Number(m[2]) === 0 ? null : Number(m[1]) / Number(m[2]);
	m = new RegExp(`^(\\d+(?:[.,]\\d+)?)?\\s*([${FRACTION_CHARS}])?$`).exec(t);
	if (m && (m[1] || m[2])) {
		return (m[1] ? Number(m[1].replace(',', '.')) : 0) + (m[2] ? FRACTIONS[m[2]] : 0);
	}
	return null;
}

const NOTE_WORDS =
	/\b(?:large|medium|small|big|fresh|chopped|finely|roughly|sliced|diced|minced|grated|peeled|crushed|to taste|optional|groß(?:e|er|es)?|mittelgroß(?:e|er|es)?|klein(?:e|er|es)?|frisch(?:e|er|es)?|gehackt|nach belieben|nach geschmack|etwas|evtl\.?)\b/gi;

function cleanName(name: string, amount: number | null): string {
	return name
		.replace(/\((n|en|e|s|er|nen)\)/g, (_, s: string) => (amount !== null && amount > 1 ? s : ''))
		.replace(/^\s*(?:of\s+|von\s+)/i, '')
		.replace(/\s+/g, ' ')
		.replace(/^[,;\s]+|[,;\s]+$/g, '');
}

function splitUnit(rest: string): { def: UnitDef | null; cup: boolean; tail: string } {
	const m = /^([\p{L}]+)\.?(?:\s+|$)(.*)$/u.exec(rest);
	if (!m) return { def: null, cup: false, tail: rest };
	const word = m[1].toLocaleLowerCase('de-DE');
	if (CUP_WORDS.has(word)) return { def: null, cup: true, tail: m[2] };
	const def = UNIT_MAP.get(word);
	return def ? { def, cup: false, tail: m[2] } : { def: null, cup: false, tail: rest };
}

/** Menge und Einheit aus dem Anfang eines Textes („200g“, „2 EL“, „1 ½ cups“). */
function readAmount(text: string) {
	const t = text.trim().replace(/(\d)([a-zäöü])/gi, '$1 $2');
	const m = AMOUNT.exec(t);
	if (!m) return { amount: null, rest: t };
	const low = parseNumber(m[1]);
	const high = m[2] ? parseNumber(m[2]) : null;
	// Bei „2–3“ lieber genug einkaufen
	return { amount: high ?? low, rest: t.slice(m[0].length) };
}

function build(
	amount: number | null,
	unitText: string,
	name: string,
	note: string | null,
	lang: 'de' | 'en'
): Ingredient {
	const { def, cup, tail } = splitUnit(unitText);
	let unit: string | null = null;
	let value = amount;
	let rest = tail;
	if (cup) {
		const nameForDensity = `${rest} ${name}`;
		const grams = CUP_GRAMS.find(([re]) => re.test(nameForDensity))?.[1];
		unit = grams ? 'g' : 'ml';
		value = value === null ? null : value * (grams ?? CUP_ML);
	} else if (def) {
		unit = def.unit;
		value = value === null ? null : value * def.factor;
	} else if (!name) {
		rest = unitText;
	}
	// Chefkoch: „Zwiebel(n)“ → Zwiebeln bzw. Zwiebel
	let fullName = (name || rest)
		.trim()
		.replace(/\((n|en|e|s|er|nen)\)/g, (_, s: string) => (value !== null && value > 1 ? s : ''));
	const notes: string[] = note ? [note] : [];
	if (name && rest.trim()) notes.push(rest.trim());
	// Bekannte Zutat als Ganzes („chopped tomatoes“) vor dem Abtrennen von Zusätzen
	const whole = lang === 'en' ? translateIngredient(fullName) : fullName;
	if (lang === 'en' && whole !== fullName.trim()) {
		return {
			amount: value,
			unit,
			name: whole.charAt(0).toLocaleUpperCase('de-DE') + whole.slice(1),
			note:
				notes
					.map((n) => n.trim())
					.filter(Boolean)
					.join(', ') || null
		};
	}
	fullName = fullName.replace(NOTE_WORDS, (w) => {
		notes.push(w.toLocaleLowerCase('de-DE'));
		return ' ';
	});
	fullName = fullName.replace(/\s*\(([^)]*)\)\s*$/, (_, inner: string) => {
		notes.push(inner);
		return '';
	});
	let finalName = cleanName(fullName, value);
	if (lang === 'en') finalName = translateIngredient(finalName);
	if (!finalName) finalName = cleanName(rest, value) || '?';
	return {
		amount: value,
		unit,
		name: finalName.charAt(0).toLocaleUpperCase('de-DE') + finalName.slice(1),
		note:
			notes
				.map((n) => n.trim())
				.filter(Boolean)
				.join(', ') || null
	};
}

/** Eine Zutatenzeile wie „200 g Mehl (Type 405)“ oder „2 cloves garlic, minced“. */
export function parseIngredientLine(line: string, lang: 'de' | 'en' = 'de'): Ingredient {
	const text = line.replace(/\s+/g, ' ').trim();
	const { amount, rest } = readAmount(text);
	const comma = rest.indexOf(',');
	const main = comma >= 0 ? rest.slice(0, comma) : rest;
	const note = comma >= 0 ? rest.slice(comma + 1).trim() : null;
	const { def, cup, tail } = splitUnit(main);
	const unitText = def || cup ? main.slice(0, main.length - tail.length) : '';
	return build(amount, unitText, def || cup ? tail : main, note, lang);
}

/** TheMealDB: Menge („1 ½ cups“, „Pinch“, „To taste“) und Zutat getrennt. */
export function parseMeasure(measure: string, ingredient: string, lang: 'de' | 'en' = 'en') {
	const { amount, rest } = readAmount(measure.replace(/\s+/g, ' '));
	const { def, cup, tail } = splitUnit(rest);
	const unitText = def || cup ? rest.slice(0, rest.length - tail.length) : '';
	const note = def || cup ? tail.trim() : rest.trim();
	// „Pinch“ ohne Zahl ist eine Prise
	const value = amount ?? (def ? 1 : null);
	return build(value, unitText, ingredient.trim(), note || null, lang);
}

/** Auf andere Portionenzahl umrechnen. */
export function scaleIngredient(ing: Ingredient, factor: number): Ingredient {
	return ing.amount === null ? ing : { ...ing, amount: ing.amount * factor };
}

const METRIC = new Set(['g', 'kg', 'ml', 'l']);
const COUNTABLE = new Set([
	null,
	'Zehe',
	'Dose',
	'Pck.',
	'Bund',
	'Becher',
	'Glas',
	'Würfel',
	'Kopf',
	'Stange',
	'Scheibe',
	'Blatt',
	'Zweig'
]);

function roundMetric(value: number): number {
	if (value < 10) return Math.round(value * 10) / 10;
	if (value < 50) return Math.round(value);
	if (value < 500) return Math.round(value / 5) * 5;
	return Math.round(value / 10) * 10;
}

/** Große Mengen in kg/l, kleine in g/ml – und sinnvoll gerundet. */
export function normalize(
	amount: number,
	unit: string | null
): { amount: number; unit: string | null } {
	if (unit === 'kg' && amount < 1) return normalize(amount * 1000, 'g');
	if (unit === 'l' && amount < 1) return normalize(amount * 1000, 'ml');
	if ((unit === 'g' || unit === 'ml') && amount >= 1000) {
		return { amount: Math.round(amount / 10) / 100, unit: unit === 'g' ? 'kg' : 'l' };
	}
	if (unit === 'kg' || unit === 'l') return { amount: Math.round(amount * 100) / 100, unit };
	if (unit === 'g' || unit === 'ml') return { amount: roundMetric(amount), unit };
	// Löffel, Stück & Co.: auf Viertel
	return { amount: Math.max(0.25, Math.round(amount * 4) / 4), unit };
}

const VULGAR: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };

/** Zahl auf Deutsch: 1,5 kg – aber 1½ EL */
export function formatAmount(amount: number, unit: string | null): string {
	if (METRIC.has(unit ?? '')) return String(amount).replace('.', ',');
	const whole = Math.floor(amount);
	const frac = VULGAR[String(Math.round((amount - whole) * 100) / 100)];
	if (frac) return whole > 0 ? `${whole}${frac}` : frac;
	return String(Math.round(amount * 100) / 100).replace('.', ',');
}

const PLURAL: Record<string, string> = {
	Zehe: 'Zehen',
	Dose: 'Dosen',
	Scheibe: 'Scheiben',
	Stange: 'Stangen',
	Tasse: 'Tassen',
	Prise: 'Prisen',
	Kopf: 'Köpfe',
	Zweig: 'Zweige',
	Blatt: 'Blätter',
	Glas: 'Gläser'
};

/** „500 g“, „2 EL“, „3“ – oder null, wenn es keine Menge gibt */
export function formatQuantity(amount: number | null, unit: string | null): string | null {
	if (amount === null) return unit;
	const n = normalize(amount, unit);
	const num = formatAmount(n.amount, n.unit);
	if (!n.unit) return num;
	return `${num} ${n.amount > 1 ? (PLURAL[n.unit] ?? n.unit) : n.unit}`;
}

/** Für die Einkaufsliste: Stückzahlen aufrunden (1,5 Zwiebeln → 2). */
export function shoppingQuantity(ing: Ingredient): string | null {
	if (ing.amount === null) return ing.unit;
	const amount = COUNTABLE.has(ing.unit) ? Math.ceil(ing.amount - 1e-9) : ing.amount;
	return formatQuantity(amount, ing.unit);
}

/** Zeile für Lieblingsgerichte: „500 g Hackfleisch“ */
export function ingredientText(ing: Ingredient): string {
	const q = formatQuantity(ing.amount, ing.unit);
	return [q, ing.name].filter(Boolean).join(' ');
}

const BASE: Record<string, { base: string; factor: number }> = {
	g: { base: 'g', factor: 1 },
	kg: { base: 'g', factor: 1000 },
	ml: { base: 'ml', factor: 1 },
	l: { base: 'ml', factor: 1000 }
};

/** „1,5 kg“ → { amount: 1.5, unit: 'kg' } (für das Zusammenrechnen auf der Einkaufsliste) */
export function parseQuantity(text: string): { amount: number; unit: string | null } | null {
	const m = /^(\S+?)(?:\s+(.+))?$/.exec(text.trim());
	if (!m) return null;
	const amount = parseNumber(m[1]);
	if (amount === null) return null;
	const word = m[2]?.replace(/\.$/, '').toLocaleLowerCase('de-DE');
	if (!word) return { amount, unit: null };
	const def = UNIT_MAP.get(word);
	if (def) return { amount: amount * def.factor, unit: def.unit };
	return { amount, unit: m[2] };
}

/**
 * Zwei Mengen auf der Einkaufsliste zusammenrechnen: 200 g + 1 kg = 1,2 kg.
 * Passen die Einheiten nicht zusammen, stehen beide da („2 EL + 100 ml“).
 */
export function addQuantities(a: string | null, b: string | null): string | null {
	if (!a) return b;
	if (!b) return a;
	const qa = parseQuantity(a);
	const qb = parseQuantity(b);
	if (qa && qb) {
		const ba = qa.unit ? BASE[qa.unit] : undefined;
		const bb = qb.unit ? BASE[qb.unit] : undefined;
		if (ba && bb && ba.base === bb.base) {
			return formatQuantity(qa.amount * ba.factor + qb.amount * bb.factor, ba.base);
		}
		if (qa.unit === qb.unit) return formatQuantity(qa.amount + qb.amount, qa.unit);
	}
	return `${a} + ${b}`.slice(0, 60);
}

/** Was man meist im Haus hat – beim Übernehmen erst einmal nicht angehakt */
export function isPantryStaple(name: string): boolean {
	return /^(?:salz|pfeffer|wasser|öl|olivenöl|pflanzenöl|rapsöl|sonnenblumenöl|salz und pfeffer|salt|pepper|water)\b/i.test(
		name.trim()
	);
}
