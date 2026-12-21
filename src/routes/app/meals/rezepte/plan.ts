import { MEAL_SLOTS, type MealSlot } from '#lib/meals.js';
import { isValidDate } from '#lib/special-days.js';

/** Aus dem Essensplan heraus gesucht: für welchen Tag und welche Mahlzeit? */
export function planTarget(params: URLSearchParams): { date: string; slot: MealSlot } | null {
	const date = params.get('date') ?? '';
	const slot = params.get('slot') as MealSlot;
	return isValidDate(date) && MEAL_SLOTS.includes(slot) ? { date, slot } : null;
}
