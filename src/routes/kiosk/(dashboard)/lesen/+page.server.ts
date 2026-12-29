import type { Actions } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { readBookPage } from '#lib/server/reading.js';
import { formFail } from '#lib/server/validation.js';

/** „Hör mir zu“: Seite fotografieren – der Text bleibt nur auf dem Bildschirm */
export const actions: Actions = {
	page: async (event) => {
		const { family } = requireDevice(event);
		const form = await event.request.formData();
		try {
			const photo = form.get('photo');
			const text = await readBookPage(family, photo instanceof File ? photo : null);
			return { text, say: 'Ich habe die Seite. Tippe auf „Ich lese vor“ und lies laut.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
