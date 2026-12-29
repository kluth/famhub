import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	addOccasion,
	listOccasions,
	removeOccasion,
	setGiftDone,
	setRsvp
} from '#lib/server/occasions.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('orga'));
	const today = todayFor(family);
	const [list, people] = await Promise.all([
		listOccasions(family.id, today),
		listFamilyMembers(family.id)
	]);
	return {
		today,
		occasions: list,
		people: people.filter((p) => p.role !== 'guest').map((p) => ({ id: p.id, name: p.displayName }))
	};
};

export const actions: Actions = {
	add: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await addOccasion(family.id, form, todayFor(family));
			return { saved: 'Anlass eingetragen – Erinnerungen stehen im Fristenwächter.' };
		} catch (e) {
			return formFail(e, { person: raw(form, 'person'), title: raw(form, 'title') });
		}
	},
	rsvp: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await setRsvp(family.id, raw(form, 'id'), raw(form, 'rsvp'));
			return { saved: 'Antwort gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	gift: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await setGiftDone(family.id, raw(form, 'id'), raw(form, 'done') === '1');
			return { saved: raw(form, 'done') === '1' ? 'Geschenk ist da.' : 'Geschenk wieder offen.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		await removeOccasion(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Anlass entfernt.' };
	}
};
