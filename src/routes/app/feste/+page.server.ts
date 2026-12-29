import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { listParties, parsePartyForm, saveParty } from '#lib/server/parties.js';
import { todayFor } from '#lib/server/today.js';
import { formFail } from '#lib/server/validation.js';
import { liveKey } from '#lib/live-topics.js';
import { dayLabel } from '#lib/knowledge.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('family'));
	const today = todayFor(family);
	const [list, people] = await Promise.all([listParties(family.id), listFamilyMembers(family.id)]);
	const nameOf = new Map(people.map((p) => [p.id, p.displayName]));
	return {
		today,
		parties: list.map((p) => ({
			id: p.id,
			title: p.title,
			label: dayLabel(p.day, today),
			past: p.day < today,
			forName: p.forMemberId ? (nameOf.get(p.forMemberId) ?? null) : null
		})),
		children: people
			.filter((p) => p.role === 'child')
			.map((p) => ({ id: p.id, name: p.displayName }))
	};
};

export const actions: Actions = {
	create: async (event) => {
		const { family, member } = requireParent(event);
		const form = await event.request.formData();
		let id: string;
		try {
			id = await saveParty(
				family.id,
				null,
				parsePartyForm(form, await listFamilyMembers(family.id)),
				member
			);
		} catch (e) {
			return formFail(e);
		}
		redirect(303, `/app/feste/${id}`);
	}
};
