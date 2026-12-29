/**
 * Essensplan: reine Logik, im Browser und auf dem Server nutzbar.
 */
import { addDays, weekStart } from '#lib/chores/schedule.js';
import { itemKey } from '#lib/shopping/parse.js';

export type MealSlot = 'lunch' | 'dinner';

export const MEAL_SLOTS: MealSlot[] = ['lunch', 'dinner'];

export const SLOT_LABELS: Record<MealSlot, string> = { lunch: 'Mittag', dinner: 'Abend' };

export const MEAL_ICONS = [
	'🍝',
	'🍕',
	'🍔',
	'🌭',
	'🌮',
	'🥗',
	'🍲',
	'🍛',
	'🍜',
	'🥘',
	'🍳',
	'🥞',
	'🐟',
	'🍗',
	'🥩',
	'🥔',
	'🍚',
	'🥪',
	'🧆',
	'🍽️'
];

export const DEFAULT_MEAL_ICON = '🍽️';

export const MAX_MEAL_TITLE = 60;
export const MAX_INGREDIENTS = 40;
export const MAX_INGREDIENT_LENGTH = 80;

/** Reihenfolge zählt: Spezielles („Nudelsuppe“) vor Allgemeinem („Nudel“). */
const ICON_RULES: [RegExp, string][] = [
	[/nudelsuppe|ramen|pho\b|udon/, '🍜'],
	[/suppe|eintopf|chili|gulasch/, '🍲'],
	[/pizza|flammkuchen/, '🍕'],
	[/spaghetti|nudel|pasta|lasagne|maultasche|spätzle|tortellini|gnocchi/, '🍝'],
	[/burger/, '🍔'],
	[/würstchen|wurst|hot ?dog/, '🌭'],
	[/taco|wrap|burrito|quesadilla|fajita/, '🌮'],
	[/salat|bowl/, '🥗'],
	[/curry|dal\b/, '🍛'],
	[/paella|pfanne|auflauf|gratin/, '🥘'],
	[/pfannkuchen|pancake|crêpe|crepe|waffel|kaiserschmarrn|eierkuchen/, '🥞'],
	[/rührei|spiegelei|omelett|\beier?\b|frittata/, '🍳'],
	[/fisch|lachs|forelle|thunfisch|garnele/, '🐟'],
	[/hähnchen|huhn|hühnchen|chicken|nugget|pute/, '🍗'],
	[/steak|braten|schnitzel|frikadelle|bulette|rind|hack/, '🥩'],
	[/kartoffel|pommes|püree|rösti|reibekuchen/, '🥔'],
	[/reis|risotto|sushi/, '🍚'],
	[/brot|sandwich|toast|stulle/, '🥪'],
	[/falafel|hummus|döner/, '🧆']
];

/** Passendes Bild zu einem frei eingegebenen Gericht („Spaghetti Bolognese“ → 🍝). */
export function guessMealIcon(title: string): string {
	const text = title.toLocaleLowerCase('de-DE');
	return ICON_RULES.find(([re]) => re.test(text))?.[1] ?? DEFAULT_MEAL_ICON;
}

/**
 * Zutaten aus einem Textfeld: eine je Zeile, Aufzählungszeichen weg, doppelte raus.
 * Kommas trennen nicht, weil sie in Mengen vorkommen („1,5 kg Kartoffeln“).
 */
export function parseIngredients(text: string): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const line of text.split(/\r?\n/)) {
		const value = line
			.replace(/^\s*(?:[-*•·–]|\d+[.)])\s+/, '')
			.trim()
			.replace(/\s+/g, ' ');
		if (!value) continue;
		const key = itemKey(value);
		if (seen.has(key)) continue;
		seen.add(key);
		result.push(value);
	}
	return result;
}

/** Die Tage einer Planwoche, Montag bis Sonntag. */
export function planWeek(date: string): string[] {
	const monday = weekStart(date);
	return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Schlüssel für die Zuordnung Tag + Mahlzeit. */
export function mealKey(date: string, slot: MealSlot): string {
	return `${date}:${slot}`;
}

/** Welche Mahlzeit ist „als Nächstes dran“? Bis 14 Uhr das Mittagessen, danach das Abendessen. */
export function currentSlot(hour: number): MealSlot {
	return hour < 14 ? 'lunch' : 'dinner';
}

/**
 * Die Mahlzeit, um die es gerade geht: mittags das Mittagessen (oder, falls keins geplant,
 * das Abendessen), ab 14 Uhr nur noch das Abendessen.
 */
export function nextMeal<T extends { slot: MealSlot }>(list: T[], slot: MealSlot): T | null {
	const order: MealSlot[] = slot === 'lunch' ? ['lunch', 'dinner'] : ['dinner'];
	for (const s of order) {
		const meal = list.find((m) => m.slot === s);
		if (meal) return meal;
	}
	return null;
}

/** Wer unterwegs oder im Urlaub ist, isst nicht mit (P16); krank zu Hause isst mit */
export const NOT_EATING = new Set(['away', 'vacation']);

/** Wie viele essen an `day` mit? */
export function eatersOn(
	memberIds: string[],
	absences: { memberId: string; fromDay: string; toDay: string; reason: string }[],
	day: string
): number {
	return memberIds.filter(
		(id) =>
			!absences.some(
				(a) => a.memberId === id && NOT_EATING.has(a.reason) && a.fromDay <= day && day <= a.toDay
			)
	).length;
}
