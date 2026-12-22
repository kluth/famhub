import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { listScans, readLetter, readPages } from '#lib/server/letters.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { FormError, formFail } from '#lib/server/validation.js';

/** Jede Anfrage kostet die Familie Geld: höchstens 20 Briefe pro Stunde */
const limiter = new RateLimiter(20, 60 * 60 * 1000);

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	return {
		hasKey: !!family.voiceAiKey,
		scans: (await listScans(family.id)).map((s) => ({
			...s,
			createdAt: s.createdAt.toISOString()
		}))
	};
};

export const actions: Actions = {
	scan: async (event) => {
		const { family, member } = requireParent(event);
		let id: string;
		try {
			if (!limiter.consume(family.id)) {
				throw new FormError('Gerade wurden sehr viele Briefe gelesen. Bitte später noch einmal.');
			}
			const form = await event.request.formData();
			id = await readLetter(family, member, await readPages(form));
		} catch (e) {
			return formFail(e);
		}
		redirect(303, `/app/letters/${id}`);
	}
};
