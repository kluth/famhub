import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import * as shopping from '#lib/server/shopping.js';
import { createPost } from '#lib/server/posts.js';
import { formFail, FormError, raw } from '#lib/server/validation.js';
import { MAX_SHARED_ITEMS, readShared, sharedNote, shoppingCandidates } from '#lib/pwa/share.js';
import { POST_MAX_LENGTH } from '#lib/notes.js';

/** Ziel von „Teilen“ aus anderen Apps (siehe share_target im Manifest). */
export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	const shared = readShared(event.url.searchParams);
	return {
		shared,
		note: sharedNote(shared),
		items: shoppingCandidates(shared.text || shared.title),
		lists: await shopping.listLists(family.id)
	};
};

export const actions: Actions = {
	shopping: async (event) => {
		const { family, member } = requireFamilyMember(event);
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
