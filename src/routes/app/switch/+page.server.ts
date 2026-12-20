import { redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { members, sessions } from '#lib/server/db/schema.js';
import { requireUser } from '#lib/server/auth.js';
import { raw } from '#lib/server/validation.js';

export const load: PageServerLoad = () => redirect(303, '/app');

export const actions: Actions = {
	default: async (event) => {
		const { user, session } = requireUser(event);
		const familyId = raw(await event.request.formData(), 'familyId');
		const [membership] = await db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.userId, user.id), eq(members.familyId, familyId)));
		if (membership) {
			await db
				.update(sessions)
				.set({ activeFamilyId: familyId })
				.where(eq(sessions.id, session.id));
		}
		redirect(303, '/app');
	}
};
