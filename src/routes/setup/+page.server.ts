import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { hashSecret } from '#lib/server/crypto.js';
import { startSession } from '#lib/server/auth.js';
import { createUser } from '#lib/server/families.js';
import { checkSetupToken, clearSetupToken, needsSetup } from '#lib/server/setup.js';
import { FormError, email, formFail, password, str, raw } from '#lib/server/validation.js';
import { authLimiter, clientAddress } from '#lib/server/rate-limit.js';

export const load: PageServerLoad = async ({ url }) => {
	if (!(await needsSetup())) redirect(303, '/login');
	return { token: url.searchParams.get('token') ?? '' };
};

export const actions: Actions = {
	default: async (event) => {
		const form = await event.request.formData();
		try {
			if (!authLimiter.consume(`setup:${clientAddress(event)}`)) {
				throw new FormError('Zu viele Versuche. Bitte später erneut versuchen.');
			}
			if (!(await needsSetup())) redirect(303, '/login');
			if (!checkSetupToken(form.get('token') as string | null)) {
				throw new FormError(
					'Das Einrichtungs-Token ist ungültig. Du findest es im Server-Log.',
					'token'
				);
			}
			const user = await createUser({
				displayName: str(form, 'displayName', { label: 'Name', max: 60 }),
				email: email(form),
				passwordHash: await hashSecret(password(form)),
				isServerAdmin: true
			});
			clearSetupToken();
			await startSession(event, user.id);
		} catch (e) {
			return formFail(e, {
				displayName: raw(form, 'displayName'),
				email: raw(form, 'email')
			});
		}
		redirect(303, '/admin');
	}
};
