import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { getDish } from '#lib/server/meals.js';
import { kioskActor, requireKioskMember } from '#lib/server/kiosk.js';
import { formFail, FormError, raw } from '#lib/server/validation.js';
import {
	approveCook,
	endCook,
	getCook,
	moveCook,
	setCookPortions,
	startCook
} from '#lib/server/cooking.js';
import { cookView, DANGER_LABELS } from '#lib/cooking.js';
import { liveKey } from '#lib/live-topics.js';
import { portionsToday } from '#lib/server/meal-ratings.js';

export const load: PageServerLoad = async (event) => {
	const { family, device } = requireDevice(event);
	event.depends(liveKey('meals'));
	const [dish, cook, eaters] = await Promise.all([
		getDish(family.id, event.params.id),
		getCook(device.id),
		portionsToday(family, event.params.id).catch(() => null)
	]);
	if (!dish) error(404, 'Gericht nicht gefunden.');
	const here = cook?.dish.id === dish.id ? cook.session : null;
	const view = here ? cookView(dish.steps, here.step, here.kids, here.approved) : null;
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
			minutes: dish.minutes
		},
		cook:
			here && view
				? {
						...view,
						dangerLabel: view.danger ? DANGER_LABELS[view.danger] : null,
						kids: here.kids,
						portions: here.portions
					}
				: null,
		/** Heute auf dem Plan: so viele essen mit (P10) */
		eaters
	};
};

export const actions: Actions = {
	start: async (event) => {
		const { device, family } = requireDevice(event);
		const form = await event.request.formData();
		try {
			const say = await startCook(
				family.id,
				device.id,
				event.params.id,
				Number(raw(form, 'portions')),
				form.has('kids')
			);
			return { say };
		} catch (e) {
			return formFail(e);
		}
	},
	step: async (event) => {
		const { device, family } = requireDevice(event);
		const form = await event.request.formData();
		const delta = Math.sign(Number(raw(form, 'delta')) || 0);
		return { say: await moveCook(family.id, device.id, delta) };
	},
	approve: async (event) => {
		try {
			const { device, family, member } = await requireKioskMember(event);
			if (member.role !== 'parent')
				throw new FormError('Das gibt ein Erwachsener frei – bitte Mama oder Papa anmelden.');
			return { say: await approveCook(family.id, device.id, member) };
		} catch (e) {
			return formFail(e);
		}
	},
	portions: async (event) => {
		const { device, family } = await kioskActor(event);
		const form = await event.request.formData();
		await setCookPortions(family.id, device.id, Number(raw(form, 'portions')) || 1);
		return {};
	},
	end: async (event) => {
		const { device, family } = requireDevice(event);
		await endCook(family.id, device.id);
		return {};
	}
};
