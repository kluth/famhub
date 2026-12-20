import { and, eq, isNull } from 'drizzle-orm';
import type { PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { devices } from '#lib/server/db/schema.js';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	const [familyMembers, activeDevices] = await Promise.all([
		listFamilyMembers(family.id),
		db
			.select({ id: devices.id })
			.from(devices)
			.where(and(eq(devices.familyId, family.id), isNull(devices.revokedAt)))
	]);
	return { members: familyMembers.map(publicMember), deviceCount: activeDevices.length };
};
