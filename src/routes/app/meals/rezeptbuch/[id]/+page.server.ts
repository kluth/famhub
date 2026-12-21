import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { getDish, nextMealOf } from '#lib/server/meals.js';
import { addRecipeItems, ensureLists, listLists } from '#lib/server/shopping.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { dishIngredients } from '#lib/recipes/dish.js';
import { shoppingQuantity } from '#lib/recipes/quantity.js';

const MAX_PORTIONS = 30;

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('meals'));
	const dish = await getDish(family.id, event.params.id);
	if (!dish) error(404, 'Gericht nicht gefunden.');
	const today = todayFor(family);
	await ensureLists(family.id);
	const [next, lists] = await Promise.all([
		nextMealOf(family.id, dish.id, today),
		listLists(family.id)
	]);
	return {
		dish: {
			id: dish.id,
			name: dish.name,
			icon: dish.icon,
			image: dish.image,
			ingredients: dish.ingredients,
			servings: dish.servings,
			steps: dish.steps,
			stepsLang: dish.stepsLang,
			minutes: dish.minutes,
			sourceUrl: dish.sourceUrl,
			recipeRef: dish.recipeRef
		},
		next,
		today,
		lists: lists.map((l) => ({ id: l.id, name: l.name, icon: l.icon })),
		canPlan: member.role === 'parent'
	};
};

export const actions: Actions = {
	/** Angehakte Zutaten (auf die gewählten Portionen umgerechnet) auf die Einkaufsliste */
	shop: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const dish = await getDish(family.id, event.params.id);
			if (!dish) throw new FormError('Gericht nicht gefunden.');
			const portions = Number(raw(form, 'portions') || dish.servings || 1);
			if (!Number.isInteger(portions) || portions < 1 || portions > MAX_PORTIONS) {
				throw new FormError(`Bitte 1 bis ${MAX_PORTIONS} Portionen.`, 'portions');
			}
			const take = new Set(form.getAll('take').map((v) => Number(v)));
			const chosen = dishIngredients(dish.ingredients, dish.servings, portions).filter((_, i) =>
				take.has(i)
			);
			if (!chosen.length) throw new FormError('Bitte mindestens eine Zutat anhaken.');
			const { added, merged } = await addRecipeItems({
				familyId: family.id,
				listId: raw(form, 'listId'),
				items: chosen.map((i) => ({ name: i.name, quantity: shoppingQuantity(i) })),
				memberId: member.id
			});
			const n = added + merged;
			return {
				saved:
					`${n} ${n === 1 ? 'Zutat' : 'Zutaten'} auf der Einkaufsliste` +
					(merged ? ` (${merged} mit schon vorhandenen zusammengerechnet).` : '.')
			};
		} catch (e) {
			return formFail(e);
		}
	}
};
