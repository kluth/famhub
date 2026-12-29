import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import * as shopping from '#lib/server/shopping.js';
import { createPost } from '#lib/server/posts.js';
import { formFail, FormError, raw } from '#lib/server/validation.js';
import { MAX_SHARED_ITEMS, readShared, sharedNote, shoppingCandidates } from '#lib/pwa/share.js';
import { POST_MAX_LENGTH } from '#lib/notes.js';
import { readChat } from '#lib/server/letters.js';
import { chatAnswer } from '#lib/chat.js';
import { todayFor } from '#lib/server/today.js';
import { RateLimiter } from '#lib/server/rate-limit.js';

const chatLimiter = new RateLimiter(20, 60 * 60 * 1000);

/** Ziel von „Teilen“ aus anderen Apps (siehe share_target im Manifest). */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	const shared = readShared(event.url.searchParams);
	const text = [shared.title, shared.text].filter(Boolean).join('\n');
	// Vorschau mit den Regeln: lohnt sich „Auswerten“?
	const preview = text ? chatAnswer(text, todayFor(family), []) : null;
	const hints = preview
		? preview.events.length +
			preview.items.length +
			preview.specials.length +
			preview.deadlines.length +
			preview.bills.length +
			preview.shopping.length
		: 0;
	return {
		hints,
		chatText: text,
		isChild: member.role === 'child',
		sent: event.url.searchParams.has('sent'),
		shared,
		note: sharedNote(shared),
		items: shoppingCandidates(shared.text || shared.title),
		lists: await shopping.listLists(family.id)
	};
};

export const actions: Actions = {
	shopping: async (event) => {
		const { family, member } = requireFamilyMember(event);
		if (member.role === 'child')
			return fail(403, { error: 'Die Einkaufsliste führen die Eltern.' });
		const form = await event.request.formData();
		const listId = raw(form, 'listId');
		const items = form
			.getAll('item')
			.filter((v): v is string => typeof v === 'string' && v.trim() !== '')
			.slice(0, MAX_SHARED_ITEMS);
		if (items.length === 0)
			return fail(400, { error: 'Bitte mindestens einen Artikel auswählen.' });
		try {
			for (const input of items) {
				await shopping.addItem({ familyId: family.id, listId, input, memberId: member.id });
			}
		} catch (e) {
			return formFail(e);
		}
		redirect(303, `/app/shopping/${listId}`);
	},

	analyze: async (event) => {
		const { family, member } = requireFamilyMember(event);
		let id: string;
		try {
			if (!chatLimiter.consume(family.id)) {
				throw new FormError('Gerade wurde sehr viel ausgewertet. Bitte später noch einmal.');
			}
			id = await readChat(family, member, raw(await event.request.formData(), 'text'));
		} catch (e) {
			return formFail(e);
		}
		// Kinder können Briefe nicht übernehmen: die Eltern bekommen eine Mitteilung
		redirect(303, member.role === 'parent' ? `/app/letters/${id}` : '/app/share?sent=1');
	},

	board: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		const text = raw(form, 'text').trim();
		try {
			if (!text) throw new FormError('Die Nachricht ist leer.');
			if (text.length > POST_MAX_LENGTH)
				throw new FormError(`Höchstens ${POST_MAX_LENGTH} Zeichen.`);
			await createPost({
				familyId: family.id,
				authorMemberId: member.id,
				text,
				color: 'yellow',
				expiresAt: null
			});
		} catch (e) {
			return formFail(e);
		}
		redirect(303, '/app/board');
	}
};
