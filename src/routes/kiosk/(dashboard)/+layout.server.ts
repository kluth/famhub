import type { LayoutServerLoad } from './$types';
import { getKioskMember, requireDevice, setKioskMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicFamily, publicMember } from '#lib/server/public.js';
import { listLists } from '#lib/server/shopping.js';
import { liveKey } from '#lib/live-topics.js';

export const load: LayoutServerLoad = async (event) => {
	const { device, family } = requireDevice(event);
	event.depends(liveKey('members'), liveKey('family'), liveKey('devices'), liveKey('shopping'));
	const [familyMembers, activeMember, lists] = await Promise.all([
		listFamilyMembers(family.id),
		getKioskMember(device),
		listLists(family.id)
	]);
	// Aktivität verlängert die PIN-Anmeldung
	if (activeMember) await setKioskMember(device.id, activeMember.id);

	return {
		device: { id: device.id, name: device.name },
		family: publicFamily(family),
		members: familyMembers.map(publicMember),
		activeMemberId: activeMember?.id ?? null,
		badges: { shopping: lists.reduce((sum, l) => sum + l.openCount, 0) }
	};
};
