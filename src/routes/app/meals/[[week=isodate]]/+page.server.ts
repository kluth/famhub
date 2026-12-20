import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	addIngredientsToList,
	clearMeal,
	deleteDish,
	listDishes,
	listMeals,
	parseClearForm,
	parseDishForm,
	parseMealForm,
	saveDish,
	setMeal
} from '#lib/server/meals.js';
import { listLists } from '#lib/server/shopping.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { liveKey } from '#lib/live-topics.js';
import { planWeek } from '#lib/meals.js';
import { isValidDate } from '#lib/special-days.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('meals'), liveKey('shopping'));
	const today = todayFor(family);
	const days = planWeek(event.params.week ?? today);
	const [mealList, dishList, lists] = await Promise.all([
		listMeals(family.id, days[0], days[6]),
		listDishes(family.id),
		listLists(family.id)
	]);
	return {
		today,
		days,
		prevWeek: addDays(days[0], -7),
		nextWeek: addDays(days[0], 7),
		meals: mealList,
		dishes: dishList,
		lists: lists.map((l) => ({ id: l.id, name: l.name, icon: l.icon })),
		canPlan: member.role === 'parent'
	};
};

export const actions: Actions = {
	set: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const meal = await setMeal(family.id, parseMealForm(form));
			return { saved: `${meal.icon} ${meal.title} eingetragen.` };
		} catch (e) {
			return formFail(e);
		}
	},

	clear: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const { date, slot } = parseClearForm(form);
			await clearMeal(family.id, date, slot);
			return { saved: 'Entfernt.' };
		} catch (e) {
			return formFail(e);
		}
	},

	saveDish: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const input = parseDishForm(form);
			const { created } = await saveDish(family.id, input);
			return { saved: created ? `${input.name} gespeichert.` : `${input.name} aktualisiert.` };
		} catch (e) {
			return formFail(e);
		}
	},

	deleteDish: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await deleteDish(family.id, raw(form, 'id'));
		return { saved: 'Gericht gelöscht.' };
	},

	shop: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		try {
			const week = raw(form, 'week');
			if (!isValidDate(week)) throw new FormError('Ungültige Woche.');
			const days = planWeek(week);
			const today = todayFor(family);
			const from = days[0] < today ? today : days[0];
			if (from > days[6]) throw new FormError('Diese Woche ist schon vorbei.');
			const { added, total } = await addIngredientsToList({
				familyId: family.id,
				listId: raw(form, 'listId'),
				from,
				to: days[6],
				memberId: member.id
			});
			const already = total - added;
			return {
				saved:
					`${added} ${added === 1 ? 'Zutat' : 'Zutaten'} auf die Einkaufsliste gesetzt` +
					(already > 0 ? ` (${already} standen schon drauf).` : '.')
			};
		} catch (e) {
			return formFail(e);
		}
	}
};
