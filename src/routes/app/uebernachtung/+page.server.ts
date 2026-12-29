import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	addBed,
	addStay,
	listBeds,
	listStays,
	moveStay,
	removeBed,
	removeStay
} from '#lib/server/sleepover.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { nightPlan } from '#lib/sleepover.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('family'));
	const today = todayFor(family);
	const [beds, stays] = await Promise.all([listBeds(family.id), listStays(family.id, today)]);
	return {
		today,
		beds,
		stays,
		plan: nightPlan(beds, stays, today),
		isParent: member.role === 'parent'
	};
};

export const actions: Actions = {
	bed: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addBed(family.id, form);
			return { saved: 'Schlafplatz eingetragen.' };
		} catch (e) {
			return formFail(e, { name: raw(form, 'name') });
		}
	},
	removeBed: async (event) => {
		const { family } = requireParent(event);
		await removeBed(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Schlafplatz entfernt.' };
	},
	stay: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addStay(family.id, form, todayFor(family));
			return { saved: 'Besuch eingetragen – „Bett beziehen“ steht im Fristenwächter.' };
		} catch (e) {
			return formFail(e, { guest: raw(form, 'guest') });
		}
	},
	move: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await moveStay(family.id, raw(form, 'id'), raw(form, 'bedId'));
			return { saved: 'Schlafplatz geändert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	removeStay: async (event) => {
		const { family } = requireParent(event);
		await removeStay(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Besuch entfernt.' };
	}
};
