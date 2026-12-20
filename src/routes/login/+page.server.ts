import { redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { users } from '#lib/server/db/schema.js';
import { hashSecret, verifySecret } from '#lib/server/crypto.js';
import { startSession } from '#lib/server/auth.js';
import { needsSetup } from '#lib/server/setup.js';
import { FormError, formFail, safeRedirectTarget, raw } from '#lib/server/validation.js';
import { authLimiter, clientAddress } from '#lib/server/rate-limit.js';

// Wird geprüft, wenn es die E-Mail nicht gibt – damit die Antwortzeit nichts verrät.
let dummyHash: Promise<string> | null = null;

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.user) redirect(303, safeRedirectTarget(url.searchParams.get('redirectTo')));
	return { needsSetup: await needsSetup() };
};

export const actions: Actions = {
	default: async (event) => {
		const form = await event.request.formData();
		const emailValue = raw(form, 'email').trim().toLowerCase();
		const passwordValue = raw(form, 'password');
		try {
			const key = `login:${clientAddress(event)}`;
			if (!authLimiter.consume(key)) {
				throw new FormError('Zu viele Anmeldeversuche. Bitte in 15 Minuten erneut versuchen.');
			}
			const [user] = emailValue
				? await db.select().from(users).where(eq(users.email, emailValue))
				: [];
			dummyHash ??= hashSecret('famhub-dummy-password');
			const valid = await verifySecret(user?.passwordHash ?? (await dummyHash), passwordValue);
			if (!user || !valid) throw new FormError('E-Mail oder Passwort ist falsch.');
			// Nur Fehlversuche zählen – sonst sperren sich Familien im selben Netz gegenseitig aus
			authLimiter.refund(key);
			await startSession(event, user.id);
		} catch (e) {
			return formFail(e, { email: emailValue });
		}
		redirect(303, safeRedirectTarget(event.url.searchParams.get('redirectTo')));
	}
};
