import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { getDish } from '#lib/server/meals.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('meals'));
	const dish = await getDish(family.id, event.params.id);
	if (!dish) error(404, 'Gericht nicht gefunden.');
	return {
		dish: {
			name: dish.name,
			icon: dish.icon,
			image: dish.image,
			ingredients: dish.ingredients,
			servings: dish.servings,
			steps: dish.steps,
			stepsLang: dish.stepsLang,
			minutes: dish.minutes
		}
	};
};
