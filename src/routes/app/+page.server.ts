import { and, eq, isNull } from 'drizzle-orm';
import type { PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { devices } from '#lib/server/db/schema.js';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { liveKey } from '#lib/live-topics.js';
import { listPosts } from '#lib/server/posts.js';
import { getWeather } from '#lib/server/weather.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	event.depends(liveKey('posts'), liveKey('devices'), liveKey('members'));
	event.depends(liveKey('family'));
	const [familyMembers, activeDevices, posts, weather] = await Promise.all([
		listFamilyMembers(family.id),
		db
			.select({ id: devices.id })
			.from(devices)
			.where(and(eq(devices.familyId, family.id), isNull(devices.revokedAt))),
		listPosts(family.id, 3),
		getWeather(family.latitude, family.longitude, family.timezone)
	]);
	return {
		members: familyMembers.map(publicMember),
		deviceCount: activeDevices.length,
		posts,
		weather
	};
};
