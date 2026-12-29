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
import { applySuggestions, suggestMeals } from '#lib/server/meal-suggest.js';
import { aiConfigured } from '#lib/server/ai/access.js';
import { todayFor } from '#lib/server/today.js';
import { FormError, formFail, raw } from '#lib/server/validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { liveKey } from '#lib/live-topics.js';
import { MEAL_SLOTS, planWeek, type MealSlot } from '#lib/meals.js';
import { isValidDate } from '#lib/special-days.js';
import { listMensa, mensaDays } from '#lib/server/courses.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { dinnerHint } from '#lib/mensa.js';
import { birthdaysBetween, eatersFor, rateMeal, ratingsFor } from '#lib/server/meal-ratings.js';
import { birthdayHint, eatersText } from '#lib/eaters.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('meals'), liveKey('shopping'));
	const today = todayFor(family);
	const days = planWeek(event.params.week ?? today);
	const [mealList, dishList, lists, mensa, people] = await Promise.all([
		listMeals(family.id, days[0], days[6]),
		listDishes(family.id),
		listLists(family.id),
		listMensa(family.id).then((plans) => mensaDays(family, plans, days[0], days[6])),
		listFamilyMembers(family.id)
	]);
	// Mittags Mensa (P21c): abends reicht etwas Leichtes
	const mensaHints = Object.fromEntries(
		[...mensa].map(([day, ids]) => [
			day,
			dinnerHint(ids.map((id) => people.find((p) => p.id === id)?.displayName ?? ''))
		])
	);
	// Wer isst mit, wer hat Geburtstag, wie hat es geschmeckt (P10)
	const guestMap = new Map(mealList.map((m) => [`${m.date}|${m.slot}`, m.guests]));
	const [{ eaters, people: eaterList }, ratings] = await Promise.all([
		eatersFor(family, days[0], days[6], guestMap),
		ratingsFor(
			family.id,
			mealList.filter((m) => m.date <= today).map((m) => m.id)
		)
	]);
	const nameOf = new Map(people.map((p) => [p.id, p.displayName]));
	const eaterTexts = Object.fromEntries(
		[...eaters].map(([k, info]) => [k, eatersText(info, guestMap.get(k) ?? 0)])
	);
	const birthdayHints = Object.fromEntries(
		[...birthdaysBetween(eaterList, days[0], days[6])].map(([day, kids]) => [
			day,
			birthdayHint(kids.map((k) => k.name))
		])
	);
	const rated = Object.fromEntries(
		mealList.map((m) => {
			const rs = ratings.filter((r) => r.mealId === m.id);
			return [
				m.id,
				{
					mine: rs.find((r) => r.memberId === member.id)?.rating ?? 0,
					likes: rs.filter((r) => r.rating > 0).map((r) => nameOf.get(r.memberId) ?? ''),
					dislikes: rs.filter((r) => r.rating < 0).map((r) => nameOf.get(r.memberId) ?? '')
				}
			];
		})
	);
	return {
		today,
		days,
		eaterTexts,
		birthdayHints,
		rated,
		prevWeek: addDays(days[0], -7),
		nextWeek: addDays(days[0], 7),
		meals: mealList,
		dishes: dishList,
		lists: lists.map((l) => ({ id: l.id, name: l.name, icon: l.icon })),
		canPlan: member.role === 'parent',
		ai: aiConfigured(family),
		offersZip: !!family.offersZip,
		mensaHints
	};
};

const SLOT_CHOICES: Record<string, MealSlot[]> = {
	dinner: ['dinner'],
	lunch: ['lunch'],
	both: ['lunch', 'dinner']
};

export const actions: Actions = {
	suggest: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const week = raw(form, 'week');
			if (!isValidDate(week)) throw new FormError('Ungültige Woche.');
			const which = raw(form, 'slots');
			const slots = SLOT_CHOICES[which] ?? SLOT_CHOICES.dinner;
			const wishes = raw(form, 'wishes').slice(0, 300);
			const suggestion = await suggestMeals(family, {
				week,
				slots,
				wishes,
				useAi: raw(form, 'ai') === 'on'
			});
			return { suggestion, wishes, slotChoice: which in SLOT_CHOICES ? which : 'dinner' };
		} catch (e) {
			return formFail(e);
		}
	},

	applySuggest: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const picks = form
				.getAll('pick')
				.slice(0, 14)
				.flatMap((value) => {
					if (typeof value !== 'string') return [];
					const [date, slot, ...title] = value.split('|');
					return isValidDate(date) && (MEAL_SLOTS as string[]).includes(slot)
						? [{ date, slot: slot as MealSlot, title: title.join('|') }]
						: [];
				});
			const { added, skipped } = await applySuggestions(family, picks);
			return {
				saved:
					`${added} ${added === 1 ? 'Gericht' : 'Gerichte'} in den Plan übernommen` +
					(skipped ? ` (${skipped} schon belegt).` : '.')
			};
		} catch (e) {
			return formFail(e);
		}
	},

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

	rate: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const rating = Number(raw(form, 'rating'));
			const meal = await rateMeal(family.id, raw(form, 'mealId'), member, rating, todayFor(family));
			return {
				saved:
					rating > 0
						? `👍 ${meal.title} gemerkt.`
						: rating < 0
							? `👎 ${meal.title} gemerkt.`
							: 'Bewertung entfernt.'
			};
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
