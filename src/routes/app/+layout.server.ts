import { redirect } from '@sveltejs/kit';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { LayoutServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { families, members } from '#lib/server/db/schema.js';
import { requireUser } from '#lib/server/auth.js';
import { publicFamily, publicMember, publicUser } from '#lib/server/public.js';
import { liveKey } from '#lib/live-topics.js';

export const load: LayoutServerLoad = async (event) => {
	const { user } = requireUser(event);
	event.depends(liveKey('family'), liveKey('members'));
	const { family, member } = event.locals;

	if (!family && event.route.id !== '/app/no-family') redirect(303, '/app/no-family');

	const memberships = await db
		.select({ id: families.id, name: families.name })
		.from(members)
		.innerJoin(families, eq(members.familyId, families.id))
		.where(and(eq(members.userId, user.id), isNull(families.disabledAt)))
		.orderBy(asc(families.name));

	return {
		user: publicUser(user),
		family: family ? publicFamily(family) : null,
		member: member ? publicMember(member) : null,
		memberships
	};
};
