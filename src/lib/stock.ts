/**
 * Reste, Angebrochenes und Grundvorrat (P9): wie lange Gekochtes und Geöffnetes ungefähr
 * hält, wann der Grundvorrat nachgekauft werden sollte und wie man das sagt. Reine Logik,
 * im Browser und auf dem Server nutzbar.
 */
import { fold } from '#lib/voice/text.js';

export type StockKind = 'item' | 'leftover' | 'opened';
export type StapleLevel = 'full' | 'half' | 'low' | 'empty';

export const STAPLE_LEVELS: { key: StapleLevel; label: string; short: string }[] = [
	{ key: 'full', label: 'voll', short: 'voll' },
	{ key: 'half', label: 'halb voll', short: 'halb' },
	{ key: 'low', label: 'knapp', short: 'knapp' },
	{ key: 'empty', label: 'leer', short: 'leer' }
];

export function isStapleLevel(value: unknown): value is StapleLevel {
	return STAPLE_LEVELS.some((l) => l.key === value);
}

export function levelLabel(level: StapleLevel): string {
	return STAPLE_LEVELS.find((l) => l.key === level)?.label ?? level;
}

export const MAX_STAPLES = 120;
export const MAX_STAPLE_COUNT = 999;
export const STAPLE_NAME_MAX = 40;

/**
 * Faustregeln in Tagen (Kühlschrank). Bewusst vorsichtig: lieber einen Tag zu früh aufessen.
 * Die erste passende Regel gewinnt, also Spezielles vor Allgemeinem.
 */
const LEFTOVER_RULES: [RegExp, number][] = [
	[/fisch|lachs|thunfisch|garnele|meeresfr|sushi/, 1],
	[/reis|risotto|paella|milchreis/, 1],
	[/pilz|champignon/, 1],
	[/hack|bolognese|frikadell|bulette|burger/, 2],
	[/huhn|haehnchen|hähnchen|chicken|pute|gefluegel|geflügel/, 2],
	[/salat|tzatziki|quark/, 2],
	[/pizza|auflauf|lasagne|gratin|quiche|pfannkuchen|pancake/, 3],
	[/suppe|eintopf|chili|curry|gulasch|sosse|soße|sauce|dal/, 3],
	[/nudel|pasta|spaghetti|kartoffel|gemuese|gemüse/, 3],
	[/kuchen|torte|muffin/, 4]
];
const LEFTOVER_DEFAULT = 2;

const OPENED_RULES: [RegExp, number][] = [
	[/glaeschen|gläschen|brei/, 1],
	[/kokosmilch|kokos/, 3],
	[/milch|sahne|schmand|creme fraiche|crème fraîche|buttermilch/, 3],
	[/aufschnitt|wurst|schinken|salami|lachs/, 3],
	[/hackfleisch|fleisch|tofu/, 2],
	[/mozzarella|feta|ricotta|mascarpone/, 3],
	[/tomatenmark|passierte|tomaten|mais|bohnen|kichererbsen/, 4],
	[/saft|smoothie|pflanzendrink|haferdrink|hafermilch|sojadrink/, 5],
	[/joghurt|quark|skyr|pudding/, 4],
	[/frischkaese|frischkäse|hummus|pesto/, 7],
	[/kaese|käse|butter/, 14],
	[/mayo|mayonnaise|remoulade|marmelade|konfituere|konfitüre|nutella|aufstrich/, 30],
	[/ketchup|senf|sojasauce|essig|oel|öl|honig|sirup/, 60]
];
const OPENED_DEFAULT = 4;

/** Ungefähre Haltbarkeit in Tagen für Reste oder Angebrochenes */
export function estimateShelfDays(name: string, kind: 'leftover' | 'opened'): number {
	const text = name.toLocaleLowerCase('de-DE');
	const folded = fold(name);
	const rules = kind === 'leftover' ? LEFTOVER_RULES : OPENED_RULES;
	for (const [re, days] of rules) if (re.test(text) || re.test(folded)) return days;
	return kind === 'leftover' ? LEFTOVER_DEFAULT : OPENED_DEFAULT;
}

/** Name für den Vorrat: „Reste Bolognese“ bzw. „Sahne (offen)“ */
export function stockName(name: string, kind: StockKind): string {
	if (kind === 'leftover') return `Reste ${name}`;
	if (kind === 'opened') return `${name} (offen)`;
	return name;
}

/** Braucht ein Grundvorrat-Artikel Nachschub? Mit Besuch in Sicht schon bei „halb voll“. */
export function stapleNeedsRestock(
	staple: { level: StapleLevel; count: number | null; minCount: number | null },
	guestsSoon = false
): boolean {
	if (staple.count !== null && staple.minCount !== null) {
		const limit = guestsSoon ? staple.minCount * 2 : staple.minCount;
		if (staple.count <= limit) return true;
	}
	if (staple.level === 'low' || staple.level === 'empty') return true;
	return guestsSoon && staple.level === 'half';
}

/** Erstes Wort groß, Rest wie gesagt: „bolognese“ → „Bolognese“ */
export function capitalize(text: string): string {
	return text ? text[0].toLocaleUpperCase('de-DE') + text.slice(1) : text;
}

const ARTICLES = new Set([
	'der',
	'die',
	'das',
	'den',
	'dem',
	'vom',
	'von',
	'unser',
	'unsere',
	'unseren',
	'unserem',
	'ein',
	'eine',
	'einen',
	'etwas',
	'bisschen',
	'noch',
	'mehr'
]);
const CUT = new Set([
	'im',
	'in',
	'kuehlschrank',
	'kühlschrank',
	'gefrierschrank',
	'heute',
	'gestern',
	'da',
	'uebrig',
	'übrig',
	'mittag',
	'abend'
]);

/** Artikel vorn weg, Füllwörter hinten weg, höchstens drei Wörter */
function cleanName(words: string[]): string | null {
	let start = 0;
	while (start < words.length && ARTICLES.has(fold(words[start]))) start++;
	let end = start;
	while (end < words.length && !CUT.has(fold(words[end]))) end++;
	const kept = words.slice(start, end).map((x) => x.replace(/[.,!?„“"]/g, ''));
	if (kept.length === 0 || kept.length > 3 || kept.some((x) => !x || /\d/.test(x))) return null;
	return capitalize(kept.join(' '));
}

const split = (text: string) => text.trim().split(/\s+/).filter(Boolean);
/** Ganzer Satz klein und ohne Umlaute, Wörter bleiben getrennt */
const foldText = (text: string) => split(text).map(fold).filter(Boolean).join(' ');

/**
 * „Reste Bolognese“, „Wir haben noch Reste von der Lasagne“, „Es ist noch Suppe übrig“,
 * „Die Sahne ist angebrochen“, „Ich habe die Milch aufgemacht“.
 */
export function parseStockSpeech(
	text: string
): { kind: 'leftover' | 'opened'; name: string } | null {
	const words = split(text.replace(/[.!?]+$/, ''));
	const f = words.map(fold);
	const rest = f.findIndex((x) => x === 'reste' || x === 'rest' || x === 'resten');
	if (rest >= 0 && !f.includes('nicht')) {
		const name = cleanName(words.slice(rest + 1));
		if (name) return { kind: 'leftover', name };
	}
	const left = f.indexOf('uebrig');
	if (left > 0 && !f.includes('nichts') && !f.includes('wie') && !f.includes('was')) {
		// „Es ist noch Suppe übrig“, „Bolognese ist übrig“, „Lasagne übrig“
		const verb = f.findIndex((x) => x === 'ist' || x === 'sind' || x === 'haben' || x === 'gibt');
		const before = words.slice(0, left);
		const candidates =
			verb >= 0 && verb < left - 1 && ['es', 'wir'].includes(f[0] ?? '')
				? words.slice(verb + 1, left)
				: verb > 0
					? words.slice(0, verb)
					: before;
		const name = cleanName(candidates);
		if (name) return { kind: 'leftover', name };
	}
	const open = f.findIndex((x) =>
		['angebrochen', 'aufgemacht', 'geoeffnet', 'angefangen'].includes(x)
	);
	if (open > 0 && !f.includes('wer') && !f.includes('was')) {
		const verb = f.findIndex((x) => x === 'ist' || x === 'sind' || x === 'habe' || x === 'hab');
		const from =
			verb >= 0 && verb < open ? (f[verb] === 'habe' || f[verb] === 'hab' ? verb + 1 : 0) : 0;
		const to = verb >= 0 && verb < open && f[verb] !== 'habe' && f[verb] !== 'hab' ? verb : open;
		const name = cleanName(words.slice(from, to));
		if (name && !['ich', 'wir', 'es'].includes(fold(name))) return { kind: 'opened', name };
	}
	return null;
}

const LOW_PHRASES: [RegExp, StapleLevel][] = [
	[/\b(wird|werden|ist|sind|wirds) (fast |bald |langsam )?knapp\b/, 'low'],
	[/\bgeht zur neige\b|\bgehen zur neige\b/, 'low'],
	[/\b(ist|sind) fast (leer|alle)\b/, 'low'],
	[/\b(ist|sind) (nur )?noch halb( voll)?\b|\b(ist|sind) halb (voll|leer)\b/, 'half'],
	[/\b(ist|sind) wieder voll\b|\b(aufgefuellt|nachgefuellt)\b/, 'full']
];

const NOT_STAPLES = /zeit|geld|budget|platz|akku|batterie|strom|internet|wlan|handy|tablet/;

/**
 * Füllstand per Sprache: „Mehl wird knapp“, „Das Klopapier geht zur Neige“, „Reis ist fast leer“,
 * „Nudeln sind nur noch halb voll“, „Mehl ist wieder voll“.
 */
export function parseStapleLevel(text: string): { name: string; level: StapleLevel } | null {
	const folded = foldText(text.replace(/[.!?]+$/, ''));
	for (const [re, level] of LOW_PHRASES) {
		const m = re.exec(folded);
		if (!m) continue;
		const before = folded.slice(0, m.index).trim();
		let words = split(text).slice(0, split(before).length);
		// „Wir haben Mehl aufgefüllt“
		if (level === 'full' && /^(wir|ich) (haben|habe|hab)\b/.test(before)) words = words.slice(2);
		const name = cleanName(words);
		if (!name || NOT_STAPLES.test(fold(name)) || ['es', 'das', 'alles'].includes(fold(name)))
			return null;
		return { name, level };
	}
	return null;
}

const COUNT_UNITS = new Set([
	'rolle',
	'rollen',
	'packung',
	'packungen',
	'paket',
	'pakete',
	'flasche',
	'flaschen',
	'dose',
	'dosen',
	'glas',
	'glaeser',
	'stueck',
	'tuben',
	'tube',
	'beutel',
	'tabs',
	'kisten',
	'kiste'
]);
const NOT_COUNT = new Set([
	'minute',
	'minuten',
	'stunde',
	'stunden',
	'tag',
	'tage',
	'tagen',
	'woche',
	'wochen',
	'monat',
	'monate',
	'jahr',
	'jahre',
	'sekunden',
	'mal',
	'euro',
	'punkte',
	'punkt',
	'kinder',
	'leute',
	'personen',
	'grad'
]);
const NUMBER_WORDS: Record<string, number> = {
	null: 0,
	kein: 0,
	keine: 0,
	ein: 1,
	eine: 1,
	einen: 1,
	zwei: 2,
	drei: 3,
	vier: 4,
	fuenf: 5,
	sechs: 6,
	sieben: 7,
	acht: 8,
	neun: 9,
	zehn: 10,
	elf: 11,
	zwoelf: 12
};

/**
 * Bestand per Sprache: „Wir haben noch 3 Rollen Klopapier“, „Noch zwei Packungen Windeln da“.
 * Nur mit „noch“, damit „Ich habe 3 Äpfel gegessen“ kein Bestand wird.
 */
export function parseStapleCount(text: string): { name: string; count: number } | null {
	const words = split(text.replace(/[.!?]+$/, ''));
	const f = words.map(fold);
	const noch = f.indexOf('noch');
	if (noch < 0 || noch > 3) return null;
	if (noch > 0 && !['wir', 'haben', 'es', 'sind', 'da', 'gibt'].includes(f[0])) return null;
	const raw = f[noch + 1];
	if (raw === undefined) return null;
	const count = /^\d{1,3}$/.test(raw) ? Number(raw) : NUMBER_WORDS[raw];
	if (count === undefined || count > MAX_STAPLE_COUNT) return null;
	let from = noch + 2;
	if (NOT_COUNT.has(f[from] ?? '')) return null;
	if (COUNT_UNITS.has(f[from] ?? '')) from++;
	const name = cleanName(words.slice(from));
	if (!name || NOT_COUNT.has(fold(name))) return null;
	return { name, count };
}

/** Passt ein gesagter Name zu einem Grundvorrat-Artikel? („Klopapier“ ~ „Toilettenpapier“ nicht) */
export function sameStaple(a: string, b: string): boolean {
	const x = fold(a);
	const y = fold(b);
	if (x === y) return true;
	const [short, long] = x.length <= y.length ? [x, y] : [y, x];
	return short.length >= 4 && (long.startsWith(short) || long.endsWith(short));
}
