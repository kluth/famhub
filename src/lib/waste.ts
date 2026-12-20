/**
 * Müllabfuhr: Arten, Zuordnung aus Kalendertexten und feste Rhythmen.
 * Reine Logik, im Browser und auf dem Server nutzbar.
 */
import { addDays, dayNumber } from '#lib/chores/schedule.js';

export type WasteType = 'rest' | 'bio' | 'paper' | 'plastic' | 'glass' | 'bulky' | 'other';

export const WASTE_TYPES: Record<WasteType, { label: string; icon: string; tone: string }> = {
	rest: { label: 'Restmüll', icon: '⚫', tone: 'bg-stone-200 text-stone-800' },
	bio: { label: 'Biotonne', icon: '🟤', tone: 'bg-amber-100 text-amber-900' },
	paper: { label: 'Papier', icon: '🔵', tone: 'bg-sky-100 text-sky-900' },
	plastic: { label: 'Gelber Sack', icon: '🟡', tone: 'bg-yellow-100 text-yellow-900' },
	glass: { label: 'Glas', icon: '🟢', tone: 'bg-green-100 text-green-900' },
	bulky: { label: 'Sperrmüll', icon: '🛋️', tone: 'bg-orange-100 text-orange-900' },
	other: { label: 'Abholung', icon: '🗑️', tone: 'bg-stone-100 text-stone-700' }
};

export const WASTE_TYPE_KEYS = Object.keys(WASTE_TYPES) as WasteType[];

/** Reihenfolge zählt: „Gelbe Tonne“ ist keine Restmülltonne, „Bioabfall“ kein Restabfall. */
const RULES: [RegExp, WasteType][] = [
	[/gelb|wertstoff|verpackung|\blvp\b|plastik|kunststoff/, 'plastic'],
	[/papier|pappe|karton|\bppk\b|blaue/, 'paper'],
	[/\bbio|kompost|grün(?:gut|schnitt|abfall)|laub/, 'bio'],
	[/glas/, 'glass'],
	[/sperr/, 'bulky'],
	[/rest|haus(?:halts)?müll|graue|schwarze/, 'rest']
];

/** „Gelbe Tonne (14-tägig)“ → plastic, „Restabfall 80l“ → rest */
export function classifyWaste(summary: string): WasteType {
	const text = summary.toLocaleLowerCase('de-DE');
	return RULES.find(([re]) => re.test(text))?.[1] ?? 'other';
}

export type WasteRule = { type: WasteType; startDate: string; intervalWeeks: number };

export const WASTE_INTERVALS = [1, 2, 3, 4] as const;

/** Termine einer festen Regel („ab 6.1. alle 2 Wochen“) zwischen `from` und `to` (inklusive). */
export function ruleDates(
	rule: Pick<WasteRule, 'startDate' | 'intervalWeeks'>,
	from: string,
	to: string
) {
	const step = rule.intervalWeeks * 7;
	const start = dayNumber(rule.startDate);
	const first = Math.max(0, Math.ceil((dayNumber(from) - start) / step));
	const dates: string[] = [];
	for (let i = first; ; i++) {
		const date = addDays(rule.startDate, i * step);
		if (date > to) break;
		dates.push(date);
	}
	return dates;
}

export type Pickup = { date: string; type: WasteType; label: string };

/** Fasst Abholungen zusammen: je Tag und Art nur einmal, nach Datum sortiert. */
export function mergePickups(list: Pickup[]): Pickup[] {
	const seen = new Map<string, Pickup>();
	for (const p of list) {
		const key = `${p.date}:${p.type}`;
		if (!seen.has(key)) seen.set(key, p);
	}
	return [...seen.values()].sort(
		(a, b) =>
			a.date.localeCompare(b.date) ||
			WASTE_TYPE_KEYS.indexOf(a.type) - WASTE_TYPE_KEYS.indexOf(b.type)
	);
}

/** Abholungen nach Tag gruppiert (Reihenfolge bleibt erhalten). */
export function pickupsByDay<T extends Pick<Pickup, 'date'>>(list: T[]): Map<string, T[]> {
	const map = new Map<string, T[]>();
	for (const p of list) map.set(p.date, [...(map.get(p.date) ?? []), p]);
	return map;
}

/** Anzeigename: bei „Sonstiges“ der Text aus dem Kalender, sonst die Art. */
export function pickupLabel(p: Pick<Pickup, 'type' | 'label'>) {
	return p.type === 'other' && p.label ? p.label : WASTE_TYPES[p.type].label;
}

/** Hinweis am Vorabend: „🟡 Morgen: Gelber Sack“ */
export function wasteNotice(list: Pickup[]) {
	return {
		title: `${list.map((p) => WASTE_TYPES[p.type].icon).join('')} Morgen: ${list.map(pickupLabel).join(', ')}`,
		body: 'Heute Abend rausstellen nicht vergessen.'
	};
}

/** Was steht für die Startseite an? Morgen hat Vorrang (rausstellen!), sonst heute. */
export function pickupHint(list: Pickup[], today: string) {
	const tomorrow = addDays(today, 1);
	const next = list.filter((p) => p.date === tomorrow);
	if (next.length) return { when: 'Morgen' as const, pickups: next };
	const now = list.filter((p) => p.date === today);
	if (now.length) return { when: 'Heute' as const, pickups: now };
	return null;
}
