import type { Actions, PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { assertKioskParent, requireKioskMember } from '#lib/server/kiosk.js';
import { addTaxDoc } from '#lib/server/tax-folder.js';
import { todayFor } from '#lib/server/today.js';
import { formFail } from '#lib/server/validation.js';
import { TAX_CATEGORIES } from '#lib/tax-folder.js';

/** Steuerbeleg am Tablet fotografieren – landet in der Steuer-Mappe (nur Eltern) */
export const load: PageServerLoad = (event) => {
	const { family } = requireDevice(event);
	const year = Number(todayFor(family).slice(0, 4));
	return {
		years: [year, year - 1],
		categories: TAX_CATEGORIES.map((c) => ({ key: c.key, label: c.label, hint: c.hint }))
	};
};

export const actions: Actions = {
	add: async (event) => {
		try {
			const { device, family, member } = await requireKioskMember(event);
			assertKioskParent(device, member, 'Die Steuer-Mappe füllen bitte Mama oder Papa.');
			await addTaxDoc(family.id, member.id, await event.request.formData());
			return { say: 'Danke! Der Beleg liegt in der Steuer-Mappe.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
