/**
 * Essensvorschläge für die Woche: sammelt Rezeptbuch, Verlauf, Vorräte und Angebote und lässt
 * die Regeln (#lib/meal-suggest) – mit KI auch die Wünsche der Familie – die freien Tage füllen.
 */
import { birthdaysBetween, familyTaste } from './meal-ratings.js';
import { eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { dishes, type Family } from './db/schema.js';
import { listMeals, setMeal } from './meals.js';
import { listPantry } from './pantry.js';
import { listFamilyMembers } from './families.js';
import { offersForItemsSoon, type Offer } from './offers/index.js';
import { offerAliasesFor } from './shopping-aliases.js';
import { aiAccess, aiJson } from './ai/access.js';
import { todayFor } from './today.js';
import { FormError } from './validation.js';
import { addDays, dayNumber } from '#lib/chores/schedule.js';
import { bestOffer } from '#lib/shopping/offers.js';
import { guessMealIcon, MAX_MEAL_TITLE, planWeek, type MealSlot } from '#lib/meals.js';
import {
	keyIngredients,
	parsePlan,
	PLAN_SCHEMA,
	PLAN_SYSTEM,
	planPrompt,
	rateDish,
	suggestWeek,
	totalSavings,
	type Choice,
	type OfferHit,
	type PastMeal,
	type Suggestion
} from '#lib/meal-suggest.js';

/** So weit zurück zählt der Verlauf (zuletzt gegessen, wie beliebt) */
const HISTORY_DAYS = 90;

export type SuggestFamily = Pick<Family, 'id' | 'timezone' | 'offersZip' | 'offersRetailers'> &
	Parameters<typeof aiAccess>[0];

export type WeekSuggestion = {
	week: string;
	suggestions: (Suggestion & { idea: boolean })[];
	savings: number;
	by: 'ai' | 'rules';
	/** Angebote einbezogen (Postleitzahl eingetragen)? */
	offers: boolean;
	/** Warum die KI nicht geholfen hat (dann gelten die Regeln) */
	aiNote: string | null;
};

export async function suggestMeals(
	family: SuggestFamily,
	opts: {
		/** Woche (ein Tag daraus) – oder `range` für bestimmte Tage (z. B. die nächsten fünf) */
		week?: string;
		range?: { from: string; to: string };
		slots: MealSlot[];
		wishes: string;
		useAi: boolean;
		random?: () => number;
	}
): Promise<WeekSuggestion> {
	const today = todayFor(family);
	const days = (
		opts.range
			? Array.from(
					{ length: Math.min(14, dayNumber(opts.range.to) - dayNumber(opts.range.from) + 1) },
					(_, i) => addDays(opts.range!.from, i)
				)
			: planWeek(opts.week ?? today)
	).filter((d) => d >= today);
	if (!days.length) throw new FormError('Diese Woche ist schon vorbei.');

	const [planned, history, dishList, pantry] = await Promise.all([
		listMeals(family.id, days[0], days.at(-1)!),
		listMeals(family.id, addDays(today, -HISTORY_DAYS), addDays(days[0], -1)),
		db
			.select({
				id: dishes.id,
				name: dishes.name,
				icon: dishes.icon,
				ingredients: dishes.ingredients,
				minutes: dishes.minutes
			})
			.from(dishes)
			.where(eq(dishes.familyId, family.id)),
		listPantry(family.id)
	]);
	if (!dishList.length) {
		throw new FormError(
			'Im Rezeptbuch steht noch nichts. Leg zuerst ein paar Lieblingsgerichte an.'
		);
	}

	const taken = new Set(planned.map((m) => `${m.date}|${m.slot}`));
	const slots = days.flatMap((date) =>
		opts.slots.filter((slot) => !taken.has(`${date}|${slot}`)).map((slot) => ({ date, slot }))
	);
	if (!slots.length) throw new FormError('Für diese Tage ist schon alles geplant.');

	// Angebote zu allen wichtigen Zutaten (kurz warten, falls noch nicht im Zwischenspeicher)
	const names = [...new Set(dishList.flatMap(keyIngredients))];
	const aliases = family.offersZip
		? await offerAliasesFor(family.id, names)
		: new Map<string, string[]>();
	const { byName } = family.offersZip
		? await offersForItemsSoon(family, names, aliases)
		: { byName: new Map<string, Offer[]>() };
	const hits = new Map<string, OfferHit | null>();
	const offerFor = (name: string): OfferHit | null => {
		if (!hits.has(name)) {
			const o = bestOffer(name, byName.get(name) ?? [], {
				day: today,
				retailers: family.offersRetailers,
				aliases: aliases.get(name)
			});
			hits.set(name, o ? { retailer: o.retailer, price: o.price, oldPrice: o.oldPrice } : null);
		}
		return hits.get(name) ?? null;
	};

	const pastMeals: PastMeal[] = history.map((m) => ({
		date: m.date,
		dishId: m.dishId,
		title: m.title
	}));
	const pantryHints = pantry.map((p) => ({ name: p.name, expiresOn: p.expiresOn }));
	// Was der Familie schmeckt und wer Geburtstag hat (P10)
	const people = (await listFamilyMembers(family.id)).map((m) => ({
		id: m.id,
		name: m.displayName,
		role: m.role,
		birthday: m.birthday
	}));
	const taste = await familyTaste(family.id, today, people);
	const birthdays = birthdaysBetween(people, days[0], days.at(-1)!);
	const rules = suggestWeek({
		dishes: dishList,
		history: pastMeals,
		slots,
		planned: planned.map((m) => ({ date: m.date, slot: m.slot, dishId: m.dishId, icon: m.icon })),
		today,
		offerFor,
		pantry: pantryHints,
		random: opts.random,
		taste,
		birthdays
	});
	const base = {
		week: planWeek(days[0])[0],
		offers: !!family.offersZip
	};
	const asRules = (aiNote: string | null): WeekSuggestion => ({
		...base,
		suggestions: rules.map((s) => ({ ...s, idea: false })),
		savings: totalSavings(rules),
		by: 'rules',
		aiNote
	});

	if (!opts.useAi) return asRules(null);
	const access = await aiAccess(family);
	if (!access) return asRules(opts.wishes.trim() ? 'Wünsche berücksichtigt nur die KI.' : null);

	// Fakten je Gericht (auf den ersten freien Tag bezogen) für die KI
	const first = slots[0].date;
	const candidates = dishList.map((d) => {
		const c = rateDish(d, {
			date: first,
			today,
			history: pastMeals,
			offerFor,
			pantry: pantryHints,
			neighbours: []
		});
		const last = pastMeals
			.filter((m) => m.dishId === d.id)
			.reduce<string | null>((max, m) => (!max || m.date > max ? m.date : max), null);
		return { ...c, minutes: d.minutes, lastAgo: last ? dayNumber(first) - dayNumber(last) : null };
	});
	const members = await listFamilyMembers(family.id);
	const raw = await aiJson(
		access,
		PLAN_SYSTEM,
		PLAN_SCHEMA,
		planPrompt({
			slots,
			candidates: candidates.slice(0, 60),
			wishes: opts.wishes,
			members: members.map((m) => ({ name: m.displayName, child: m.role === 'child' }))
		})
	);
	const picks = parsePlan(raw, slots, new Set(dishList.map((d) => d.id)));
	if (!picks)
		return asRules('Die KI hat gerade nicht geantwortet – das sind die Vorschläge nach Regeln.');

	const byId = new Map(dishList.map((d) => [d.id, d]));
	const chosen = new Set(picks.map((p) => p.dishId).filter((id): id is string => !!id));
	const suggestions = slots.flatMap((slot) => {
		const pick = picks.find((p) => p.date === slot.date && p.slot === slot.slot);
		const rule = rules.find((r) => r.date === slot.date && r.slot === slot.slot);
		const options = [rule, ...(rule?.alternatives ?? [])].filter(
			(c): c is Choice => !!c && !chosen.has(c.dishId)
		);
		if (!pick) {
			// Von der KI frei gelassen: nach Regeln, aber nichts, was die KI schon eingeplant hat.
			// Sind Regelvorschlag und Alternativen schon vergeben, die übrigen Gerichte neu bewerten.
			const fallback = options.length
				? options
				: dishList
						.filter((d) => !chosen.has(d.id))
						.map((d) =>
							rateDish(d, {
								date: slot.date,
								today,
								history: pastMeals,
								offerFor,
								pantry: pantryHints,
								neighbours: []
							})
						)
						.sort((a, b) => b.score - a.score);
			const [first, ...rest] = fallback;
			if (!first) return [];
			chosen.add(first.dishId);
			return [{ ...first, ...slot, alternatives: rest.slice(0, 3), idea: false }];
		}
		const alternatives = options.slice(0, 3);
		const dish = pick.dishId ? byId.get(pick.dishId) : null;
		const choice: Choice = dish
			? rateDish(dish, {
					date: slot.date,
					today,
					history: pastMeals,
					offerFor,
					pantry: pantryHints,
					neighbours: []
				})
			: {
					dishId: '',
					name: pick.title!,
					icon: guessMealIcon(pick.title!),
					reasons: [],
					savings: 0,
					onOffer: [],
					usesUp: [],
					score: 0
				};
		const reasons = [pick.reason, ...choice.reasons.filter((r) => r !== 'Aus eurem Rezeptbuch')]
			.filter(Boolean)
			.slice(0, 3);
		return [{ ...choice, reasons, ...slot, alternatives, idea: !dish }];
	});
	return { ...base, suggestions, savings: totalSavings(suggestions), by: 'ai', aiNote: null };
}

/** Übernommene Vorschläge eintragen – nur in Plätze, die noch frei sind */
export async function applySuggestions(
	family: Pick<Family, 'id' | 'timezone'>,
	picks: { date: string; slot: MealSlot; title: string }[]
) {
	const today = todayFor(family);
	const valid = picks.filter((p) => p.date >= today && p.title.trim().length > 0);
	if (!valid.length) throw new FormError('Bitte mindestens einen Vorschlag auswählen.');
	const dates = valid.map((p) => p.date).sort();
	const planned = await listMeals(family.id, dates[0], dates.at(-1)!);
	const taken = new Set(planned.map((m) => `${m.date}|${m.slot}`));
	let added = 0;
	for (const p of valid) {
		if (taken.has(`${p.date}|${p.slot}`)) continue;
		await setMeal(family.id, {
			date: p.date,
			slot: p.slot,
			title: p.title.trim().slice(0, MAX_MEAL_TITLE),
			icon: null
		});
		taken.add(`${p.date}|${p.slot}`);
		added++;
	}
	return { added, skipped: valid.length - added };
}
