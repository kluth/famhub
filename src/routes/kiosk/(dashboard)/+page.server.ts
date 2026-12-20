import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireDevice, setKioskMember } from '#lib/server/auth.js';
import { requireKioskMember } from '#lib/server/kiosk.js';
import { formFail, raw } from '#lib/server/validation.js';
import { createPost, deletePost, listPosts, parsePostForm, setPinned } from '#lib/server/posts.js';
import { getWeather } from '#lib/server/weather.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('posts'), liveKey('family'));
	const [posts, weather] = await Promise.all([
		listPosts(family.id, 24),
		getWeather(family.latitude, family.longitude, family.timezone)
	]);
	return { posts, weather };
};

export const actions: Actions = {
	createPost: async (event) => {
		const form = await event.request.formData();
		try {
			const { device, family, member } = await requireKioskMember(event);
			const input = parsePostForm(form, family.timezone);
			await createPost({ familyId: family.id, authorMemberId: member.id, ...input });
			await setKioskMember(device.id, member.id);
			return { posted: true };
		} catch (e) {
			return formFail(e);
		}
	},

	deletePost: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			if (!(await deletePost(family.id, raw(form, 'id'), member))) {
				return fail(404, { error: 'Nachricht nicht gefunden.' });
			}
			return { deleted: true };
		} catch (e) {
			return formFail(e);
		}
	},

	pinPost: async (event) => {
		const form = await event.request.formData();
		try {
			const { family, member } = await requireKioskMember(event);
			await setPinned(family.id, raw(form, 'id'), raw(form, 'pinned') === 'true', member);
			return { pinned: true };
		} catch (e) {
			return formFail(e);
		}
	}
};
