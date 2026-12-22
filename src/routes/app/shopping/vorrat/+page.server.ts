import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { loadPantry, pantryActions } from '#lib/server/pantry-actions.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('shopping'));
	return loadPantry(family);
};

export const actions: Actions = pantryActions((event) => {
	const { family, member } = requireFamilyMember(event);
	return { family, memberId: member.id };
});
