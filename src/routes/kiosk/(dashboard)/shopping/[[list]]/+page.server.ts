import type { Actions, PageServerLoad } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { loadShopping, shoppingActions } from '#lib/server/shopping-actions.js';
import { liveKey } from '#lib/live-topics.js';
import { kioskViewer } from '#lib/server/secrets.js';

export const load: PageServerLoad = async (event) => {
	const { device, family } = requireDevice(event);
	event.depends(liveKey('shopping'), liveKey('presence'));
	return loadShopping(family, event.params.list ?? null, kioskViewer(device, family));
};

/**
 * Einkaufen geht am Tablet ohne Anmeldung (schnell etwas notieren oder abhaken).
 * Ist jemand angemeldet, wird er als Ersteller vermerkt. Listen verwalten nur Eltern in der App.
 */
const { add, toggle, update, remove, clearChecked, snoozeRestock } = shoppingActions(
	async (event) => {
		const { device, family } = requireDevice(event);
		const member = await getKioskMember(device);
		return { familyId: family.id, memberId: member?.id ?? null, canManage: false };
	}
);

export const actions: Actions = { add, toggle, update, remove, clearChecked, snoozeRestock };
