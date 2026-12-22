/**
 * Vorrat mit Haltbarkeit: wie lange noch, was bald weg muss und welche eigenen Rezepte
 * genau das aufbrauchen. Reine Logik, im Browser und auf dem Server nutzbar.
 */
import { addDays, dayNumber } from '#lib/chores/schedule.js';
import { itemWords } from '#lib/shopping/offers.js';

/** Bis so viele Tage vorher warnt FamHub (Startseite, Push am Morgen) */
export const PANTRY_SOON_DAYS = 2;
/** Rezepte zum Aufbrauchen: für alles, was in so vielen Tagen abläuft */
export const PANTRY_USE_UP_DAYS = 3;
export const MAX_PANTRY_NAME = 80;
export const MAX_PANTRY_ITEMS = 300;

/** Schnellwahl beim Einräumen */
export const SHELF_LIVES = [
	{ label: '3 Tage', days: 3 },
	{ label: '1 Woche', days: 7 },
	{ label: '2 Wochen', days: 14 },
	{ label: '1 Monat', days: 30 },
	{ label: '3 Monate', days: 91 },
	{ label: '1 Jahr', days: 365 }
] as const;

export function shelfDate(today: string, days: number): string {
	return addDays(today, days);
}

export function daysLeft(expiresOn: string, today: string): number {
	return dayNumber(expiresOn) - dayNumber(today);
}

/** „abgelaufen“, „heute“, „morgen“, „in 4 Tagen“, „bis 12.01.“ */
export function expiryLabel(expiresOn: string, today: string): string {
	const days = daysLeft(expiresOn, today);
	if (days < -1) return `seit ${-days} Tagen abgelaufen`;
	if (days === -1) return 'seit gestern abgelaufen';
	if (days === 0) return 'heute';
	if (days === 1) return 'morgen';
	if (days < 7) return `in ${days} Tagen`;
	const [y, m, d] = expiresOn.split('-');
	return y === today.slice(0, 4) ? `bis ${d}.${m}.` : `bis ${d}.${m}.${y}`;
}

export type ExpiryTone = 'gone' | 'soon' | 'ok';

export function expiryTone(expiresOn: string, today: string): ExpiryTone {
	const days = daysLeft(expiresOn, today);
	return days <= 0 ? 'gone' : days <= PANTRY_SOON_DAYS ? 'soon' : 'ok';
}

/** Was bald abläuft (oder schon abgelaufen ist), das Dringendste zuerst */
export function expiringSoon<T extends { name: string; expiresOn: string }>(
	items: T[],
	today: string,
	within = PANTRY_SOON_DAYS
): T[] {
	return items
		.filter((i) => daysLeft(i.expiresOn, today) <= within)
		.sort((a, b) => a.expiresOn.localeCompare(b.expiresOn) || a.name.localeCompare(b.name, 'de'));
}

function wordsMatch(a: string, b: string): boolean {
	if (a === b) return true;
	const [short, long] = a.length <= b.length ? [a, b] : [b, a];
	// „Hack“ ~ „Hackfleisch“, „Tomate“ ~ „Tomaten“, „Sahne“ ~ „Schlagsahne“
	return short.length >= 4 && (long.startsWith(short) || long.endsWith(short));
}

/** Passt ein Vorratsartikel zu einer Zutat? („Hackfleisch gemischt“ ~ „500 g Hackfleisch“) */
export function usesItem(ingredient: string, item: string): boolean {
	const need = itemWords(ingredient);
	return itemWords(item).some((w) => need.some((n) => wordsMatch(w, n)));
}

export type UseUpDish<D> = { dish: D; uses: string[] };

/**
 * Eigene Rezepte, die bald Ablaufendes aufbrauchen – die mit den meisten Treffern zuerst.
 */
export function useUpDishes<D extends { name: string; ingredients: string[] }>(
	items: { name: string }[],
	dishes: D[],
	limit = 3
): UseUpDish<D>[] {
	const out: UseUpDish<D>[] = [];
	for (const dish of dishes) {
		const uses = [
			...new Set(
				items
					.filter((i) => dish.ingredients.some((ing) => usesItem(ing, i.name)))
					.map((i) => i.name)
			)
		];
		if (uses.length) out.push({ dish, uses });
	}
	return out
		.sort((a, b) => b.uses.length - a.uses.length || a.dish.name.localeCompare(b.dish.name, 'de'))
		.slice(0, limit);
}

/** Prüfziffer einer GTIN/EAN (8, 12, 13 oder 14 Stellen) */
export function isValidGtin(code: string): boolean {
	if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
	const digits = [...code].map(Number);
	const check = digits.pop()!;
	const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
	return (10 - (sum % 10)) % 10 === check;
}

/** Eingetippten oder gescannten Code säubern: nur Ziffern, gültige Prüfziffer, sonst null */
export function cleanBarcode(input: string): string | null {
	const code = input.replace(/[\s-]/g, '');
	return isValidGtin(code) ? code : null;
}
