/**
 * Wer isst mit (P10): Portionen nach Essern statt fester Rezeptmenge, Bewertungen
 * („war lecker“) je Person und das Geburtstagskind, das sich das Essen aussucht.
 */
import type { MealSlot } from '#lib/meals.js';

export type Eater = { id: string; name: string; role: string; birthday?: string | null };

/** Abwesenheiten, bei denen jemand nicht mit am Tisch sitzt (krank oder frei: isst zu Hause) */
const AWAY_REASONS = new Set(['away', 'vacation']);

export type EatersInfo = {
	count: number;
	/** Wer fehlt, mit Grund („Ben (Mensa)“) */
	missing: string[];
};

export function mealEaters(opts: {
	people: Eater[];
	slot: MealSlot;
	/** Abwesenheit je Person am Tag (Grund-Schlüssel) */
	absent: Map<string, string>;
	/** Mittags in der Mensa */
	mensa: string[];
	guests: number;
}): EatersInfo {
	const missing: string[] = [];
	let count = 0;
	for (const p of opts.people) {
		const reason = opts.absent.get(p.id);
		if (reason && AWAY_REASONS.has(reason)) missing.push(`${p.name} (unterwegs)`);
		else if (opts.slot === 'lunch' && !reason && opts.mensa.includes(p.id))
			missing.push(`${p.name} (Mensa)`);
		else count++;
	}
	return { count: count + Math.max(0, opts.guests), missing };
}

export function eatersText(info: EatersInfo, guests: number): string {
	const parts = [`${info.count} ${info.count === 1 ? 'Person' : 'Personen'}`];
	if (guests > 0) parts.push(`davon ${guests} ${guests === 1 ? 'Gast' : 'Gäste'}`);
	if (info.missing.length) parts.push(`ohne ${info.missing.join(', ')}`);
	return parts.join(' · ');
}

/** Wer hat an dem Tag Geburtstag? */
export function birthdaysOn(people: Eater[], day: string): Eater[] {
	return people.filter((p) => p.birthday && p.birthday.slice(5) === day.slice(5));
}

export function birthdayHint(names: string[]): string | null {
	if (!names.length) return null;
	const who =
		names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`;
	return names.length === 1
		? `${who} hat Geburtstag und darf sich das Essen aussuchen.`
		: `${who} haben Geburtstag und dürfen sich das Essen aussuchen.`;
}

export type MealRating = { dishId: string | null; title: string; memberId: string; rating: number };

export type DishTaste = { likes: string[]; dislikes: string[]; likedBy: Set<string> };

const key = (dishId: string | null, title: string) =>
	dishId ?? `#${title.toLocaleLowerCase('de-DE')}`;

/**
 * Was die Familie von Gerichten hält: zählt je Person die letzte Bewertung (Daumen oder
 * „war lecker“). Schlüssel ist das Gericht im Rezeptbuch, sonst der Name.
 */
export function tastes(
	ratings: MealRating[],
	names: Map<string, string>
): (dish: { id: string; name: string }) => DishTaste {
	const by = new Map<string, Map<string, number>>();
	for (const r of ratings) {
		const k = key(r.dishId, r.title);
		const m = by.get(k) ?? new Map<string, number>();
		m.set(r.memberId, r.rating);
		by.set(k, m);
		// auch unter dem Namen, falls es mal ohne Rezept auf dem Plan stand
		if (r.dishId) {
			const t = key(null, r.title);
			const mt = by.get(t) ?? new Map<string, number>();
			mt.set(r.memberId, r.rating);
			by.set(t, mt);
		}
	}
	return (dish) => {
		const merged = new Map([...(by.get(key(null, dish.name)) ?? []), ...(by.get(dish.id) ?? [])]);
		const likes: string[] = [];
		const dislikes: string[] = [];
		const likedBy = new Set<string>();
		for (const [id, rating] of merged) {
			const name = names.get(id);
			if (!name) continue;
			if (rating > 0) {
				likes.push(name);
				likedBy.add(id);
			} else if (rating < 0) dislikes.push(name);
		}
		return { likes, dislikes, likedBy };
	};
}

/** Welche Mahlzeit „Das war lecker“ meint: vormittags gestern Abend, mittags heute Mittag … */
export function rateTarget(hour: number): { dayOffset: 0 | -1; slots: MealSlot[] } {
	if (hour < 11) return { dayOffset: -1, slots: ['dinner', 'lunch'] };
	if (hour < 17) return { dayOffset: 0, slots: ['lunch'] };
	return { dayOffset: 0, slots: ['dinner', 'lunch'] };
}

export function rateReply(name: string, title: string, rating: number): string {
	return rating > 0
		? `Danke, ${name}! ${title} merke ich mir als lecker.`
		: `Okay, ${name} – ${title} schlage ich dir seltener vor.`;
}
