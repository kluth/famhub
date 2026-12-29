import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember, requireParent } from '#lib/server/auth.js';
import {
	addFeed,
	listFeeds,
	refreshFeed,
	removeFeed,
	setFeedMode
} from '#lib/server/calendar-feeds.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { formFail, raw } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('calendar'), liveKey('members'));
	const [feeds, people] = await Promise.all([listFeeds(family.id), listFamilyMembers(family.id)]);
	return { feeds, people: people.map(publicMember) };
};

const count = (n: number) => `${n} ${n === 1 ? 'Termin' : 'Termine'}`;

export const actions: Actions = {
	add: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const { count: n, name } = await addFeed(family, form);
			return { saved: `„${name}“ abonniert: ${count(n)}.` };
		} catch (e) {
			return formFail(e, {
				name: raw(form, 'name'),
				url: raw(form, 'url'),
				memberId: raw(form, 'memberId'),
				mode: raw(form, 'mode')
			});
		}
	},
	refresh: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			return { saved: `Neu geladen: ${count(await refreshFeed(family, raw(form, 'id')))}.` };
		} catch (e) {
			return formFail(e);
		}
	},
	mode: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			await setFeedMode(family, raw(form, 'id'), raw(form, 'mode'));
			return { saved: 'Anzeige geändert.' };
		} catch (e) {
			return formFail(e);
		}
	},
	remove: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		await removeFeed(family.id, raw(form, 'id'));
		return { saved: 'Abo entfernt – seine Termine sind weg.' };
	}
};
