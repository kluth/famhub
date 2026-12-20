import type { LayoutServerLoad } from './$types';
import {
	KIOSK_MEMBER_TTL_MS,
	getKioskMember,
	requireDevice,
	setKioskMember
} from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicFamily, publicMember } from '#lib/server/public.js';
import { listPosts } from '#lib/server/posts.js';
import { getWeather } from '#lib/server/weather.js';
import { LIVE_TOPICS, liveKey } from '#lib/live-topics.js';

export const load: LayoutServerLoad = async (event) => {
	const { device, family } = requireDevice(event);
	event.depends(...LIVE_TOPICS.map(liveKey));
	const [familyMembers, activeMember, posts, weather] = await Promise.all([
		listFamilyMembers(family.id),
		getKioskMember(device),
		listPosts(family.id, 24),
		getWeather(family.latitude, family.longitude, family.timezone)
	]);
	// Aktivität verlängert die PIN-Anmeldung
	if (activeMember) await setKioskMember(device.id, activeMember.id);

	return {
		device: { id: device.id, name: device.name },
		family: publicFamily(family),
		members: familyMembers.map(publicMember),
		activeMemberId: activeMember?.id ?? null,
		posts,
		weather,
		kioskMemberTtlMs: KIOSK_MEMBER_TTL_MS
	};
};
