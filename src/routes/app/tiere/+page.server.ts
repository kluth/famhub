import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import { formFail, raw } from '#lib/server/validation.js';
import { todayFor } from '#lib/server/today.js';
import {
	addPet,
	addPetCare,
	petCareDone,
	petsOverview,
	removePet,
	removePetCare,
	togglePetSlot,
	updatePet
} from '#lib/server/pets.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('health'));
	return petsOverview(family);
};

type Event = Parameters<Actions[string]>[0];
const wrap = (fn: (event: Event) => Promise<object>) => async (event: Event) => {
	try {
		return await fn(event);
	} catch (e) {
		return formFail(e);
	}
};

export const actions: Actions = {
	add: wrap(async (event) => {
		const { family } = requireParent(event);
		const name = await addPet(family.id, await event.request.formData());
		return {
			saved: `${name} ist dabei – Tagesablauf und Vorsorge sind vorgeschlagen, ändert sie gern.`,
			at: 'new'
		};
	}),
	update: wrap(async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await updatePet(family.id, form);
		return { saved: 'Gespeichert.', at: raw(form, 'id') };
	}),
	remove: wrap(async (event) => {
		const { family } = requireParent(event);
		await removePet(family.id, raw(await event.request.formData(), 'id'));
		return { saved: 'Gelöscht.', at: 'new' };
	}),
	slot: wrap(async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const done = form.get('undo') === null;
		const r = await togglePetSlot(family, raw(form, 'petId'), raw(form, 'slot'), member.id, done);
		return {
			saved: done ? `${r.name}: ${r.task} erledigt.` : 'Zurückgenommen.',
			at: raw(form, 'petId')
		};
	}),
	care: wrap(async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await addPetCare(family.id, form);
		return { saved: 'Eingetragen.', at: raw(form, 'petId') };
	}),
	careDone: wrap(async (event) => {
		const { family } = requireFamilyMember(event);
		const form = await event.request.formData();
		await petCareDone(family.id, raw(form, 'id'), todayFor(family));
		return { saved: 'Erledigt – der nächste Termin ist eingeplant.', at: raw(form, 'petId') };
	}),
	careRemove: wrap(async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removePetCare(family.id, raw(form, 'id'));
		return { saved: 'Gelöscht.', at: raw(form, 'petId') };
	})
};
