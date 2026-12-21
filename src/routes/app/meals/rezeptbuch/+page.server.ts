import type { PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listDishes } from '#lib/server/meals.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('meals'));
	const dishes = await listDishes(family.id);
	return {
		dishes: dishes.map((d) => ({
			id: d.id,
			name: d.name,
			icon: d.icon,
			image: d.image,
			hasRecipe: d.hasRecipe,
			ingredients: d.ingredients.length
		})),
		canPlan: member.role === 'parent'
	};
};
