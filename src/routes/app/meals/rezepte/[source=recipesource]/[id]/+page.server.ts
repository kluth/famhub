import { error } from '@sveltejs/kit';
import { count, eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { db } from '#lib/server/db/index.js';
import { members } from '#lib/server/db/schema.js';
import { saveDish, setMeal } from '#lib/server/meals.js';
import { getRecipe, RecipeError } from '#lib/server/recipes/index.js';
import { addRecipeItems, ensureLists, listLists } from '#lib/server/shopping.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw, str } from '#lib/server/validation.js';
import {
	MAX_INGREDIENTS,
	MAX_INGREDIENT_LENGTH,
	MAX_MEAL_TITLE,
	MEAL_SLOTS,
	guessMealIcon,
	type MealSlot
} from '#lib/meals.js';
import { ingredientText, scaleIngredient, shoppingQuantity } from '#lib/recipes/quantity.js';
import type { RecipeSource } from '#lib/recipes/types.js';
import { isValidDate } from '#lib/special-days.js';
import { planTarget } from '../../plan.js';

const MAX_PORTIONS = 30;

async function loadRecipe(family: Parameters<typeof getRecipe>[0], source: string, id: string) {
	try {
		return await getRecipe(family, source as RecipeSource, id);
	} catch (e) {
		if (e instanceof RecipeError || e instanceof FormError) {
			error(e.message === 'Rezept nicht gefunden.' ? 404 : 502, e.message);
		}
		throw e;
	}
}

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	const recipe = await loadRecipe(family, event.params.source, event.params.id);
	await ensureLists(family.id);
	const [lists, [{ n }]] = await Promise.all([
		listLists(family.id),
		db.select({ n: count() }).from(members).where(eq(members.familyId, family.id))
	]);
	return {
		recipe,
		lists: lists.map((l) => ({ id: l.id, name: l.name, icon: l.icon })),
		/** Vorschlag für die Portionen: so viele, wie die Familie Mitglieder hat */
		familySize: Math.min(Math.max(n, 1), 12),
		plan: planTarget(event.url.searchParams),
		today: todayFor(family)
	};
};

export const actions: Actions = {
	use: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const recipe = await loadRecipe(family, event.params.source, event.params.id);
			const title = str(form, 'title', { label: 'Name', max: MAX_MEAL_TITLE });
			const portions = Number(raw(form, 'portions'));
			if (!Number.isInteger(portions) || portions < 1 || portions > MAX_PORTIONS) {
				throw new FormError(`Bitte 1 bis ${MAX_PORTIONS} Portionen.`, 'portions');
			}
			const factor = portions / recipe.servings;
			const scaled = recipe.ingredients.map((i) => scaleIngredient(i, factor));
			const take = new Set(form.getAll('take').map((v) => Number(v)));
			const chosen = scaled.filter((_, i) => take.has(i));

			const plan = form.get('plan') === 'on';
			const date = raw(form, 'date');
			const slot = raw(form, 'slot') as MealSlot;
			if (plan && !isValidDate(date)) throw new FormError('Bitte einen Tag wählen.', 'date');
			if (plan && !MEAL_SLOTS.includes(slot))
				throw new FormError('Bitte Mittag oder Abend wählen.');
			const keepDish = form.get('dish') === 'on';
			const listId = raw(form, 'listId');
			if (!plan && !keepDish && !listId) {
				throw new FormError('Bitte wählen, was mit dem Rezept passieren soll.');
			}
			if (listId && chosen.length === 0) {
				throw new FormError('Bitte mindestens eine Zutat für die Einkaufsliste anhaken.');
			}

			const done: string[] = [];
			let dishId: string | null = null;
			if (keepDish || plan) {
				// Ein geplantes Rezept kommt immer ins Rezeptbuch – sonst fehlt es am Tag selbst
				({ id: dishId } = await saveDish(family.id, {
					name: title,
					icon: guessMealIcon(`${title} ${recipe.title}`),
					ingredients: scaled
						.map(ingredientText)
						.map((t) => t.slice(0, MAX_INGREDIENT_LENGTH))
						.slice(0, MAX_INGREDIENTS),
					servings: portions,
					sourceUrl: recipe.sourceUrl,
					steps: recipe.steps,
					stepsLang: recipe.lang,
					image: recipe.image,
					minutes: recipe.minutes,
					recipeRef: `${recipe.source}/${recipe.id}`
				}));
				done.push('im Rezeptbuch gespeichert');
			}
			if (plan) {
				await setMeal(family.id, { date, slot, title, icon: null });
				done.push('eingeplant');
			}
			if (listId) {
				const { added, merged } = await addRecipeItems({
					familyId: family.id,
					listId,
					items: chosen.map((i) => ({ name: i.name, quantity: shoppingQuantity(i) })),
					memberId: member.id
				});
				done.push(
					`${added + merged} ${added + merged === 1 ? 'Zutat' : 'Zutaten'} auf der Einkaufsliste` +
						(merged ? ` (${merged} mit schon vorhandenen zusammengerechnet)` : '')
				);
			}
			return { saved: `${title}: ${done.join(', ')}.`, date: plan ? date : null, dishId };
		} catch (e) {
			return formFail(e);
		}
	}
};
