import type { LayoutServerLoad } from './$types';
import {
	KIOSK_MEMBER_TTL_MS,
	getKioskMember,
	requireDevice,
	setKioskMember
} from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicFamily, publicMember } from '#lib/server/public.js';

export const load: LayoutServerLoad = async (event) => {
	const { device, family } = requireDevice(event);
	event.depends('kiosk:data');
	const [familyMembers, activeMember] = await Promise.all([
		listFamilyMembers(family.id),
		getKioskMember(device)
	]);
	// Aktivität verlängert die PIN-Anmeldung
	if (activeMember) await setKioskMember(device.id, activeMember.id);

	return {
		device: { id: device.id, name: device.name },
		family: publicFamily(family),
		members: familyMembers.map(publicMember),
		activeMemberId: activeMember?.id ?? null,
		kioskMemberTtlMs: KIOSK_MEMBER_TTL_MS
	};
};
