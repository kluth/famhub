import { redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { members, sessions } from '#lib/server/db/schema.js';
import { startSession } from '#lib/server/auth.js';
import {
	InviteUsedError,
	emailTaken,
	findValidInvite,
	redeemInvite
} from '#lib/server/families.js';
import { FormError, email, formFail, password, str, raw } from '#lib/server/validation.js';
import { authLimiter, clientAddress } from '#lib/server/rate-limit.js';

export const load: PageServerLoad = async ({ params, locals }) => {
	const found = await findValidInvite(params.token);
	if (!found) return { valid: false as const };

	let alreadyMember = false;
	if (locals.user && found.invite.familyId) {
		const [m] = await db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.familyId, found.invite.familyId), eq(members.userId, locals.user.id)));
		alreadyMember = !!m;
	}

	return {
		valid: true as const,
		kind: found.invite.kind,
		familyName: found.familyName,
		label: found.invite.label,
		currentUser: locals.user
			? { displayName: locals.user.displayName, email: locals.user.email }
			: null,
		alreadyMember
	};
};

async function setActiveFamily(sessionId: string | undefined, familyId: string) {
	if (sessionId) {
		await db.update(sessions).set({ activeFamilyId: familyId }).where(eq(sessions.id, sessionId));
	}
}

export const actions: Actions = {
	/** Neues Konto anlegen und Einladung einlösen */
	register: async (event) => {
		const form = await event.request.formData();
		try {
			const key = `invite:${clientAddress(event)}`;
			if (!authLimiter.consume(key)) {
				throw new FormError('Zu viele Versuche. Bitte später erneut versuchen.');
			}
			const found = await findValidInvite(event.params.token);
			if (!found) throw new FormError('Diese Einladung ist ungültig oder abgelaufen.');
			const familyName =
				found.invite.kind === 'family'
					? str(form, 'familyName', { label: 'Familienname', max: 60 })
					: undefined;
			const newUser = {
				displayName: str(form, 'displayName', { label: 'Name', max: 60 }),
				email: email(form),
				password: password(form)
			};
			if (await emailTaken(newUser.email)) {
				throw new FormError(
					'Zu dieser E-Mail gibt es schon ein Konto. Melde dich an und öffne den Link erneut.',
					'email'
				);
			}
			const { user } = await redeemInvite({ invite: found.invite, familyName, newUser });
			authLimiter.refund(key);
			// Die neue Sitzung findet ihre Familie über resolveActiveFamily (einzige Mitgliedschaft).
			await startSession(event, user.id);
		} catch (e) {
			if (e instanceof InviteUsedError) {
				return formFail(new FormError('Diese Einladung wurde bereits verwendet.'));
			}
			return formFail(e, {
				displayName: raw(form, 'displayName'),
				email: raw(form, 'email'),
				familyName: raw(form, 'familyName')
			});
		}
		redirect(303, '/app');
	},

	/** Bereits angemeldeter Benutzer nimmt die Einladung an */
	accept: async (event) => {
		const form = await event.request.formData();
		if (!event.locals.user) redirect(303, `/login?redirectTo=/invite/${event.params.token}`);
		try {
			const found = await findValidInvite(event.params.token);
			if (!found) throw new FormError('Diese Einladung ist ungültig oder abgelaufen.');
			const familyName =
				found.invite.kind === 'family'
					? str(form, 'familyName', { label: 'Familienname', max: 60 })
					: undefined;
			const { familyId } = await redeemInvite({
				invite: found.invite,
				familyName,
				existingUser: event.locals.user
			});
			await setActiveFamily(event.locals.session?.id, familyId);
		} catch (e) {
			if (e instanceof InviteUsedError) {
				return formFail(new FormError('Diese Einladung wurde bereits verwendet.'));
			}
			return formFail(e, { familyName: raw(form, 'familyName') });
		}
		redirect(303, '/app');
	}
};
