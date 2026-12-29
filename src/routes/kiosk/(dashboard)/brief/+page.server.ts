import type { Actions } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { readLetterAtTablet, readPages } from '#lib/server/letters.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { FormError, formFail } from '#lib/server/validation.js';

/** Jede Anfrage kostet die Familie Geld: höchstens 10 Briefe pro Stunde am Tablet */
const limiter = new RateLimiter(10, 60 * 60 * 1000);

/** Elternbrief am Tablet fotografieren (P13): Vorschläge prüfen die Eltern in der App */
export const actions: Actions = {
	scan: async (event) => {
		const { family, device } = requireDevice(event);
		try {
			if (!limiter.consume(family.id)) {
				throw new FormError('Gerade wurden sehr viele Briefe gelesen. Bitte später noch einmal.');
			}
			const member = await getKioskMember(device);
			const read = await readLetterAtTablet(
				family,
				member,
				await readPages(await event.request.formData())
			);
			return {
				...read,
				say: read.sensitive
					? 'Danke! Der Brief ist vertraulich – die Eltern bekommen ihn aufs Handy.'
					: `Danke! ${read.summary ?? ''} Die Eltern prüfen die Vorschläge in der App.`
			};
		} catch (e) {
			return formFail(e);
		}
	}
};
