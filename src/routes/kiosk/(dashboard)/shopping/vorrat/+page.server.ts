import type { Actions, PageServerLoad } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { loadPantry, pantryActions } from '#lib/server/pantry-actions.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('shopping'));
	return loadPantry(family);
};

/** Einräumen geht am Tablet ohne Anmeldung – wie die Einkaufsliste */
export const actions: Actions = pantryActions(async (event) => {
	const { device, family } = requireDevice(event);
	const member = await getKioskMember(device);
	return { family, memberId: member?.id ?? null };
});
