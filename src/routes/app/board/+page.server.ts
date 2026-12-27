import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { liveKey } from '#lib/live-topics.js';
import {
	createPost,
	deletePost,
	listPosts,
	parsePostForm,
	readPostPhoto,
	setPinned
} from '#lib/server/posts.js';
import { formFail, raw } from '#lib/server/validation.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('posts'));
	return { posts: await listPosts(family.id, 50, new Date(), member.id) };
};

export const actions: Actions = {
	create: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const photo = await readPostPhoto(form);
			const input = parsePostForm(form, family.timezone, new Date(), !!photo);
			await createPost({ familyId: family.id, authorMemberId: member.id, ...input, photo });
			return { created: true };
		} catch (e) {
			return formFail(e);
		}
	},

	delete: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			if (!(await deletePost(family.id, raw(form, 'id'), member))) {
				return fail(404, { error: 'Nachricht nicht gefunden.' });
			}
			return { deleted: true };
		} catch (e) {
			return formFail(e);
		}
	},

	pin: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const ok = await setPinned(
				family.id,
				raw(form, 'id'),
				raw(form, 'pinned') === 'true',
				member
			);
			if (!ok) return fail(404, { error: 'Nachricht nicht gefunden.' });
			return { pinned: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
