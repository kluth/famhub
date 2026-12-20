import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { LIST_ICONS, loadShopping, shoppingActions } from '#lib/server/shopping-actions.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('shopping'));
	return {
		...(await loadShopping(family.id, event.params.list ?? null)),
		canManage: member.role === 'parent',
		listIcons: LIST_ICONS
	};
};

export const actions: Actions = shoppingActions((event) => {
	const { family, member } = requireFamilyMember(event);
	return { familyId: family.id, memberId: member.id, canManage: member.role === 'parent' };
});
