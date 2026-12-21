import type { Actions, PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { requireKioskMember } from '#lib/server/kiosk.js';
import {
	assertCanPlan,
	clearMeal,
	listDishes,
	listMeals,
	parseClearForm,
	parseMealForm,
	setMeal
} from '#lib/server/meals.js';
import { todayFor } from '#lib/server/today.js';
import { formFail } from '#lib/server/validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('meals'));
	const today = todayFor(family);
	// Am Tablet immer ab heute: die nächsten sieben Tage
	const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
	const [mealList, dishList] = await Promise.all([
		listMeals(family.id, days[0], days[6]),
		listDishes(family.id)
	]);
	return {
		today,
		days,
		meals: mealList,
		dishes: dishList.map((d) => ({ id: d.id, name: d.name, icon: d.icon })),
		/** Gerichte, zu denen es am Tablet etwas zum Nachlesen gibt */
		withRecipe: dishList.filter((d) => d.hasRecipe || d.ingredients.length > 0).map((d) => d.id)
	};
};

export const actions: Actions = {
	set: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			assertCanPlan(member);
			// Lieblingsgericht angetippt statt getippt
			const pick = form.get('pick');
			if (typeof pick === 'string' && pick) form.set('title', pick);
			const meal = await setMeal(family.id, parseMealForm(form));
			return { saved: meal.title, icon: meal.icon };
		} catch (e) {
			return formFail(e);
		}
	},

	clear: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			assertCanPlan(member);
			const { date, slot } = parseClearForm(form);
			await clearMeal(family.id, date, slot);
			return { cleared: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
