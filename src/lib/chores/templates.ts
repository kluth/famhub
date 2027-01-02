/**
 * Aufgaben-Vorlagen mit Platzhaltern: „{Raum} aufräumen“ + Auswahlliste „Raum“
 * (Küche, Bad, …). Beim Anlegen wird der Platzhalter per Auswahl gefüllt – mehrere
 * Auswahlen ergeben je eine eigene Aufgabe oder zusammen eine („Küche und Bad aufräumen“).
 */
import { fold, tokenize } from '#lib/voice/text.js';

export const TEMPLATE_TITLE_MAX = 60;
export const LIST_NAME_MAX = 20;
export const ITEM_MAX = 30;
export const MAX_ITEMS = 40;
export const MAX_LISTS = 12;
export const MAX_TEMPLATES = 60;
/** Höchstens so viele Aufgaben auf einmal aus einer Vorlage */
export const MAX_EXPAND = 12;

export type ChoreList = { id: string; name: string; items: string[] };
export type ChoreTemplate = { id: string; title: string; icon: string; points: number };

export const DEFAULT_LISTS: { name: string; items: string[] }[] = [
	{
		name: 'Raum',
		items: [
			'Küche',
			'Bad',
			'Wohnzimmer',
			'Kinderzimmer',
			'Schlafzimmer',
			'Flur',
			'Keller',
			'Garten'
		]
	},
	{
		name: 'Ding',
		items: [
			'Geschirr',
			'Spielzeug',
			'Wäsche',
			'Schuhe',
			'Jacken',
			'Schulsachen',
			'Bücher',
			'Einkäufe'
		]
	}
];

export const DEFAULT_TEMPLATES: { title: string; icon: string; points: number }[] = [
	{ title: '{Raum} aufräumen', icon: '🧸', points: 5 },
	{ title: '{Raum} saugen', icon: '🧹', points: 10 },
	{ title: '{Raum} wischen', icon: '🪣', points: 10 },
	{ title: '{Ding} wegräumen', icon: '🧺', points: 3 }
];

const SLOT = /\{([^{}]{1,20})\}/g;

/** Platzhalter einer Vorlage in Reihenfolge, ohne Doppelte: „{Ding} ins {Raum}“ → Ding, Raum */
export function placeholders(title: string): string[] {
	return [...new Set([...title.matchAll(SLOT)].map((m) => m[1].trim()))];
}

/** Platzhalter füllen; fehlende Werte bleiben als Name stehen */
export function fillTemplate(title: string, values: Record<string, string>): string {
	const text = title.replace(SLOT, (_, name: string) => values[name.trim()] ?? name.trim());
	return capitalize(text.replace(/\s+/g, ' ').trim());
}

function capitalize(s: string): string {
	return s ? s[0].toLocaleUpperCase('de-DE') + s.slice(1) : s;
}

/** „Küche“, „Küche und Bad“, „Küche, Bad und Flur“ */
export function joinGerman(items: string[]): string {
	if (items.length <= 1) return items[0] ?? '';
	return `${items.slice(0, -1).join(', ')} und ${items[items.length - 1]}`;
}

/**
 * Titel aus Vorlage und Auswahl. Einzeln: je Kombination eine Aufgabe (höchstens MAX_EXPAND);
 * zusammen: eine Aufgabe mit allen Auswahlen. Ohne Auswahl für einen Platzhalter: leer.
 */
export function expandTemplate(
	title: string,
	picks: Record<string, string[]>,
	together = false
): string[] {
	const names = placeholders(title);
	if (!names.length) return [fillTemplate(title, {})];
	if (names.some((n) => !(picks[n] ?? []).length)) return [];
	if (together) {
		return [fillTemplate(title, Object.fromEntries(names.map((n) => [n, joinGerman(picks[n])])))];
	}
	let combos: Record<string, string>[] = [{}];
	for (const n of names) {
		combos = combos.flatMap((c) => picks[n].map((v) => ({ ...c, [n]: v })));
	}
	return [...new Set(combos.slice(0, MAX_EXPAND).map((c) => fillTemplate(title, c)))];
}

/** Fehlertext, wenn eine Vorlage nicht passt – sonst null */
export function templateProblem(title: string, listNames: string[]): string | null {
	const t = title.trim();
	if (!t) return 'Bitte einen Text für die Vorlage eingeben.';
	if (t.length > TEMPLATE_TITLE_MAX) return `Höchstens ${TEMPLATE_TITLE_MAX} Zeichen.`;
	if (/[{}]/.test(t.replace(SLOT, ''))) return 'Platzhalter bitte so schreiben: {Raum}';
	const unknown = placeholders(t).filter((n) => !listNames.some((l) => fold(l) === fold(n)));
	if (unknown.length) {
		return `Keine Auswahlliste „${unknown[0]}“ – bitte unten anlegen oder eine vorhandene nehmen.`;
	}
	return null;
}

/** Listenname zum Platzhalter (Groß-/Kleinschreibung egal) */
export function listFor(name: string, lists: ChoreList[]): ChoreList | undefined {
	return lists.find((l) => fold(l.name) === fold(name));
}

/** Einträge aus „Küche, Bad; Flur“ */
export function splitItems(text: string): string[] {
	return [
		...new Set(
			text
				.split(/[,;\n]/)
				.map((s) => s.replace(/\s+/g, ' ').trim().slice(0, ITEM_MAX))
				.filter(Boolean)
		)
	];
}

const PREFIXES = ['auf', 'weg', 'ab', 'aus', 'ein', 'zusammen', 'sauber'];

/** Kommt das feste Wort der Vorlage im Gesprochenen vor? Auch trennbar: „räum … auf“ */
function wordSpoken(word: string, norms: string[]): boolean {
	if (norms.includes(word)) return true;
	const prefix = PREFIXES.find((p) => word.startsWith(p) && word.length > p.length + 2);
	if (!prefix || !norms.includes(prefix)) return false;
	const stem = word.slice(prefix.length).replace(/e?n$/, '');
	return stem.length >= 3 && norms.some((n) => n.startsWith(stem));
}

/** Welche Einträge der Liste wurden genannt? (mehrteilige Einträge zusammenhängend) */
function itemsSpoken(list: ChoreList, norms: string[]): string[] {
	return list.items.filter((item) => {
		const parts = tokenize(item).map((t) => t.norm);
		if (!parts.length) return false;
		for (let i = 0; i + parts.length <= norms.length; i++) {
			if (parts.every((p, k) => norms[i + k] === p || norms[i + k] === `${p}n`)) return true;
		}
		return false;
	});
}

/**
 * Passt das Gesprochene zu einer Vorlage? „Bad und Küche aufräumen“ → Vorlage „{Raum} aufräumen“
 * mit Bad und Küche. Alle festen Wörter müssen vorkommen, für jeden Platzhalter ein Eintrag.
 */
export function matchTemplate(
	text: string,
	templates: ChoreTemplate[],
	lists: ChoreList[]
): { template: ChoreTemplate; titles: string[] } | null {
	const norms = tokenize(text).map((t) => t.norm);
	let best: { template: ChoreTemplate; titles: string[]; score: number } | null = null;
	for (const template of templates) {
		const names = placeholders(template.title);
		if (!names.length) continue;
		const fixed = tokenize(template.title.replace(SLOT, ' ')).map((t) => t.norm);
		if (!fixed.length || !fixed.every((w) => wordSpoken(w, norms))) continue;
		const picks: Record<string, string[]> = {};
		for (const n of names) {
			const list = listFor(n, lists);
			const found = list ? itemsSpoken(list, norms) : [];
			if (!found.length) break;
			picks[n] = found;
		}
		if (Object.keys(picks).length !== names.length) continue;
		const score = fixed.length * 10 + names.length;
		if (!best || score > best.score) {
			best = { template, titles: expandTemplate(template.title, picks), score };
		}
	}
	return best && { template: best.template, titles: best.titles };
}
