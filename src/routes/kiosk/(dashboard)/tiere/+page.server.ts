import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { OTHER_MEMBER, kioskActor } from '#lib/server/kiosk.js';
import { FormError, raw } from '#lib/server/validation.js';
import { petsOverview, togglePetSlot } from '#lib/server/pets.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('health'));
	return petsOverview(family);
};

export const actions: Actions = {
	/** Füttern/Gassi abhaken – darf jeder, auch ohne Anmeldung (dann ohne Namen) */
	slot: async (event) => {
		try {
			const { family, member, mismatch } = await kioskActor(event);
			if (mismatch) throw new FormError(OTHER_MEMBER);
			const form = await event.request.formData();
			const done = form.get('undo') === null;
			await togglePetSlot(family, raw(form, 'petId'), raw(form, 'slot'), member?.id ?? null, done);
			return { saved: true };
		} catch (e) {
			if (e instanceof FormError) return fail(400, { error: e.message });
			throw e;
		}
	}
};
