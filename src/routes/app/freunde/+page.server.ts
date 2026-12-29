import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { todayFor } from '#lib/server/today.js';
import { formFail } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import {
	addFriend,
	askPlaydate,
	decidePlaydate,
	deleteFriend,
	listFriends,
	listPlaydates
} from '#lib/server/kids.js';

/** Freunde je Kind mit Eltern-Kontakt und Verabredungen (P18) */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('together'), liveKey('members'));
	const today = todayFor(family);
	const [people, list, dates] = await Promise.all([
		listFamilyMembers(family.id),
		listFriends(family.id, member),
		listPlaydates(family.id, member, today)
	]);
	return {
		today,
		isParent: member.role === 'parent',
		kids: people.filter((p) => p.role === 'child').map(publicMember),
		friends: list,
		playdates: dates
	};
};

const values = (form: FormData) => Object.fromEntries(form) as Record<string, string>;

export const actions: Actions = {
	friend: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			await addFriend(family, member, form);
			return { saved: 'Freund gespeichert.' };
		} catch (e) {
			return formFail(e, values(form));
		}
	},
	unfriend: async (event) => {
		const { family, member } = requireFamilyMember(event);
		await deleteFriend(family, member, await event.request.formData());
		return { saved: 'Entfernt.' };
	},
	ask: async (event) => {
		const { family, member } = requireFamilyMember(event);
		const form = await event.request.formData();
		try {
			const status = await askPlaydate(family, member, form);
			return {
				saved:
					status === 'asked'
						? 'Gefragt – deine Eltern bekommen Bescheid.'
						: 'Verabredung steht im Kalender.'
			};
		} catch (e) {
			return formFail(e, values(form));
		}
	},
	decide: async (event) => {
		const { family, member } = requireFamilyMember(event);
		try {
			const status = await decidePlaydate(family, member, await event.request.formData());
			return { saved: status === 'yes' ? 'Zugesagt – steht im Kalender.' : 'Abgesagt.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
