/** Essensplan und Lieblingsgerichte einer Familie. */
import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { dishes, meals, members, type Member } from './db/schema.js';
import { listAbsences } from './escort.js';
import { listShiftPlans } from './shifts.js';
import { eatsMeal } from '#lib/shifts.js';
import { publish } from './events.js';
import { addItem, addRecipeItems } from './shopping.js';
import { dishIngredients } from '#lib/recipes/dish.js';
import { shoppingQuantity } from '#lib/recipes/quantity.js';
import { FormError, raw, str } from './validation.js';
import { isValidDate } from '#lib/special-days.js';
import {
	MAX_INGREDIENTS,
	MAX_INGREDIENT_LENGTH,
	MAX_MEAL_TITLE,
	MEAL_ICONS,
	MEAL_SLOTS,
	eatersOn,
	guessMealIcon,
	parseIngredients,
	type MealSlot
} from '#lib/meals.js';

const UUID = /^[0-9a-f-]{36}$/i;

export function listMeals(familyId: string, from: string, to: string) {
	return db
		.select({
			id: meals.id,
			date: meals.date,
			slot: meals.slot,
			title: meals.title,
			icon: meals.icon,
			dishId: meals.dishId,
			guests: meals.guests
		})
		.from(meals)
		.where(and(eq(meals.familyId, familyId), gte(meals.date, from), lte(meals.date, to)))
		.orderBy(asc(meals.date), asc(meals.slot));
}

export function listDishes(familyId: string) {
	return db
		.select({
			id: dishes.id,
			name: dishes.name,
			icon: dishes.icon,
			ingredients: dishes.ingredients,
			hasRecipe: sql<boolean>`cardinality(${dishes.steps}) > 0 or ${dishes.recipeRef} is not null`,
			image: dishes.image
		})
		.from(dishes)
		.where(eq(dishes.familyId, familyId))
		.orderBy(sql`lower(${dishes.name})`);
}

/** Ein Gericht aus dem Rezeptbuch */
export async function getDish(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [dish] = await db
		.select()
		.from(dishes)
		.where(and(eq(dishes.familyId, familyId), eq(dishes.id, id)));
	return dish ?? null;
}

/** Wann das Gericht als Nächstes (ab heute) auf dem Plan steht */
export async function nextMealOf(familyId: string, dishId: string, today: string) {
	const [meal] = await db
		.select({ date: meals.date, slot: meals.slot })
		.from(meals)
		.where(and(eq(meals.familyId, familyId), eq(meals.dishId, dishId), gte(meals.date, today)))
		.orderBy(asc(meals.date), asc(meals.slot))
		.limit(1);
	return meal ?? null;
}

async function dishByName(familyId: string, name: string) {
	const [dish] = await db
		.select()
		.from(dishes)
		.where(and(eq(dishes.familyId, familyId), sql`lower(${dishes.name}) = lower(${name})`));
	return dish ?? null;
}

/** Nur Eltern planen das Essen – am Tablet wie in der App. */
export function assertCanPlan(member: Pick<Member, 'role'>) {
	if (member.role !== 'parent') throw new FormError('Den Essensplan ändern Mama oder Papa.');
}

function parseDay(form: FormData) {
	const date = raw(form, 'date');
	if (!isValidDate(date)) throw new FormError('Ungültiger Tag.');
	const slot = raw(form, 'slot') as MealSlot;
	if (!MEAL_SLOTS.includes(slot)) throw new FormError('Bitte Mittag oder Abend wählen.');
	return { date, slot };
}

export function parseMealForm(form: FormData) {
	const { date, slot } = parseDay(form);
	const title = str(form, 'title', { label: 'Gericht', max: MAX_MEAL_TITLE });
	const icon = raw(form, 'icon');
	if (icon && !MEAL_ICONS.includes(icon)) throw new FormError('Bitte ein Bild auswählen.');
	const guests = Math.max(0, Math.min(30, Math.round(Number(raw(form, 'guests')) || 0)));
	return { date, slot, title, icon: icon || null, guests };
}

export function parseClearForm(form: FormData) {
	return parseDay(form);
}

/**
 * Trägt ein Gericht ein (ersetzt, was an dem Tag schon stand). Heißt es wie ein Lieblingsgericht,
 * wird es damit verknüpft – dann kennt der Plan auch die Zutaten.
 */
export async function setMeal(
	familyId: string,
	input: { date: string; slot: MealSlot; title: string; icon: string | null; guests?: number }
) {
	const dish = await dishByName(familyId, input.title);
	const values = {
		title: dish?.name ?? input.title,
		icon: input.icon ?? dish?.icon ?? guessMealIcon(input.title),
		dishId: dish?.id ?? null,
		...(input.guests === undefined ? {} : { guests: input.guests })
	};
	await db
		.insert(meals)
		.values({ familyId, date: input.date, slot: input.slot, ...values })
		.onConflictDoUpdate({ target: [meals.familyId, meals.date, meals.slot], set: values });
	publish(familyId, 'meals');
	return values;
}

export async function clearMeal(familyId: string, date: string, slot: MealSlot) {
	await db
		.delete(meals)
		.where(and(eq(meals.familyId, familyId), eq(meals.date, date), eq(meals.slot, slot)));
	publish(familyId, 'meals');
}

export function parseDishForm(form: FormData) {
	const name = str(form, 'name', { label: 'Name', max: MAX_MEAL_TITLE });
	const iconRaw = raw(form, 'icon');
	if (iconRaw && !MEAL_ICONS.includes(iconRaw)) throw new FormError('Bitte ein Bild auswählen.');
	const ingredients = parseIngredients(raw(form, 'ingredients'));
	if (ingredients.length > MAX_INGREDIENTS) {
		throw new FormError(`Höchstens ${MAX_INGREDIENTS} Zutaten.`, 'ingredients');
	}
	if (ingredients.some((i) => i.length > MAX_INGREDIENT_LENGTH)) {
		throw new FormError(
			`Eine Zutat darf höchstens ${MAX_INGREDIENT_LENGTH} Zeichen haben.`,
			'ingredients'
		);
	}
	return { name, icon: iconRaw || guessMealIcon(name), ingredients };
}

/** Legt ein Lieblingsgericht an oder aktualisiert es (gleicher Name, Groß-/Kleinschreibung egal). */
export async function saveDish(
	familyId: string,
	input: ReturnType<typeof parseDishForm> & {
		servings?: number | null;
		sourceUrl?: string | null;
		/** Aus der Rezeptsuche: fürs Rezeptbuch */
		steps?: string[];
		stepsLang?: string | null;
		image?: string | null;
		minutes?: number | null;
		recipeRef?: string | null;
	}
) {
	const existing = await dishByName(familyId, input.name);
	let dishId: string;
	if (existing) {
		await db.update(dishes).set(input).where(eq(dishes.id, existing.id));
		dishId = existing.id;
	} else {
		const [dish] = await db
			.insert(dishes)
			.values({ familyId, ...input })
			.returning({ id: dishes.id });
		dishId = dish.id;
	}
	// Schon geplante Mahlzeiten gleichen Namens bekommen die Zutaten mit
	await db
		.update(meals)
		.set({ dishId, title: input.name })
		.where(and(eq(meals.familyId, familyId), sql`lower(${meals.title}) = lower(${input.name})`));
	publish(familyId, 'meals');
	return { created: !existing, id: dishId };
}

export async function deleteDish(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(dishes).where(and(eq(dishes.familyId, familyId), eq(dishes.id, id)));
	publish(familyId, 'meals');
}

/**
 * Setzt die Zutaten aller geplanten Gerichte von `from` bis `to` auf eine Einkaufsliste.
 * Was dort schon offen steht, wird zusammengeführt statt doppelt eingetragen.
 */
export async function addIngredientsToList(opts: {
	familyId: string;
	listId: string;
	from: string;
	to: string;
	memberId: string | null;
}) {
	const planned = await listMeals(opts.familyId, opts.from, opts.to);
	const dishIds = [...new Set(planned.map((m) => m.dishId).filter((id): id is string => !!id))];
	const [linked, people, away] = await Promise.all([
		dishIds.length
			? db
					.select({ id: dishes.id, ingredients: dishes.ingredients, servings: dishes.servings })
					.from(dishes)
					.where(and(eq(dishes.familyId, opts.familyId), inArray(dishes.id, dishIds)))
			: [],
		db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.familyId, opts.familyId), inArray(members.role, ['parent', 'child']))),
		listAbsences(opts.familyId, opts.from, opts.to)
	]);
	const shifts = await listShiftPlans(opts.familyId);
	const memberIds = people.map((p) => p.id);
	// Gerichte mit Portionsangabe: je Mahlzeit auf die Esser des Tages umrechnen (P16),
	// ohne Angabe wie bisher einmal je Gericht
	const scaled: { name: string; quantity: string | null }[] = [];
	const plain = new Set<string>();
	for (const meal of planned) {
		const dish = linked.find((d) => d.id === meal.dishId);
		if (!dish?.ingredients.length) continue;
		if (!dish.servings) {
			plain.add(dish.id);
			continue;
		}
		// Wer Schicht hat oder nach dem Nachtdienst schläft, isst nicht mit (P16)
		const atTable = memberIds.filter((id) =>
			eatsMeal(
				shifts.find((p) => p.memberId === id),
				meal.date,
				meal.slot
			)
		);
		const eaters = eatersOn(atTable, away, meal.date);
		if (eaters === 0) continue;
		scaled.push(
			...dishIngredients(dish.ingredients, dish.servings, eaters).map((i) => ({
				name: i.name,
				quantity: shoppingQuantity(i)
			}))
		);
	}
	const ingredients = parseIngredients(
		linked
			.filter((d) => plain.has(d.id))
			.flatMap((d) => d.ingredients)
			.join('\n')
	);
	if (ingredients.length === 0 && scaled.length === 0) {
		throw new FormError(
			'Für diese Tage sind keine Zutaten hinterlegt. Trag sie bei den Lieblingsgerichten ein.'
		);
	}
	let added = 0;
	for (const input of ingredients) {
		const { merged } = await addItem({ ...opts, input });
		if (!merged) added++;
	}
	if (scaled.length) {
		const result = await addRecipeItems({
			familyId: opts.familyId,
			listId: opts.listId,
			items: scaled,
			memberId: opts.memberId
		});
		added += result.added;
		return { added, total: ingredients.length + result.added + result.merged };
	}
	return { added, total: ingredients.length };
}

/** Was gibt es heute? Für Tablet-Startseite und App-Übersicht. */
export async function mealsOn(familyId: string, date: string) {
	const list = await listMeals(familyId, date, date);
	return list.map((m) => ({ slot: m.slot, title: m.title, icon: m.icon }));
}
