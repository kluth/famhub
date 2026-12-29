import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { listScans, readChat, readLetter, readPages } from '#lib/server/letters.js';
import { raw } from '#lib/server/validation.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { FormError, formFail } from '#lib/server/validation.js';

/** Jede Anfrage kostet die Familie Geld: höchstens 20 Briefe pro Stunde */
const limiter = new RateLimiter(20, 60 * 60 * 1000);

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	const q = (event.url.searchParams.get('q') ?? '').trim().slice(0, 60);
	return {
		hasKey: !!family.voiceAiKey,
		q,
		scans: (await listScans(family.id, q)).map((s) => ({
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
	},
	chat: async (event) => {
		const { family, member } = requireParent(event);
		let id: string;
		try {
			if (!limiter.consume(family.id)) {
				throw new FormError('Gerade wurde sehr viel gelesen. Bitte später noch einmal.');
			}
			id = await readChat(family, member, raw(await event.request.formData(), 'text'));
		} catch (e) {
			return formFail(e);
		}
		redirect(303, `/app/letters/${id}`);
	}
};
