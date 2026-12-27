import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { LIST_ICONS, loadShopping, shoppingActions } from '#lib/server/shopping-actions.js';
import { liveKey } from '#lib/live-topics.js';
import { memberViewer } from '#lib/calendar/filters.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';

export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('shopping'));
	const [shop, familyMembers] = await Promise.all([
		loadShopping(family, event.params.list ?? null, memberViewer(member.id)),
		listFamilyMembers(family.id)
	]);
	return {
		...shop,
		secret: { me: member.id, members: familyMembers.map(publicMember) },
		canManage: member.role === 'parent',
		listIcons: LIST_ICONS
	};
};

export const actions: Actions = shoppingActions((event) => {
	const { family, member } = requireFamilyMember(event);
	return { familyId: family.id, memberId: member.id, canManage: member.role === 'parent' };
});
