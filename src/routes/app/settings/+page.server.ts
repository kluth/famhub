import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { families, members, users } from '#lib/server/db/schema.js';
import {
	invalidateUserSessions,
	requireFamilyMember,
	requireParent,
	requireUser
} from '#lib/server/auth.js';
import { hashSecret, verifySecret } from '#lib/server/crypto.js';
import { FormError, formFail, optionalNumber, password, str, raw } from '#lib/server/validation.js';

const TIMEZONES = new Set(Intl.supportedValuesOf('timeZone'));

export const load: PageServerLoad = (event) => {
	requireFamilyMember(event);
	return { timezones: [...TIMEZONES] };
};

export const actions: Actions = {
	family: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const name = str(form, 'name', { label: 'Familienname', max: 60 });
			const timezone = str(form, 'timezone', { label: 'Zeitzone' });
			if (!TIMEZONES.has(timezone)) throw new FormError('Unbekannte Zeitzone.');
			const latitude = optionalNumber(form, 'latitude', {
				min: -90,
				max: 90,
				label: 'Breitengrad'
			});
			const longitude = optionalNumber(form, 'longitude', {
				min: -180,
				max: 180,
				label: 'Längengrad'
			});
			if ((latitude === null) !== (longitude === null)) {
				throw new FormError('Bitte Breiten- und Längengrad gemeinsam angeben.');
			}
			await db
				.update(families)
				.set({ name, timezone, latitude, longitude })
				.where(eq(families.id, family.id));
			return { saved: 'Familieneinstellungen gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},

	account: async (event) => {
		const { user } = requireUser(event);
		const form = await event.request.formData();
		try {
			const displayName = str(form, 'displayName', { label: 'Name', max: 60 });
			await db.update(users).set({ displayName }).where(eq(users.id, user.id));
			// Anzeigename in der aktiven Familie mitziehen, falls er dort noch dem alten Namen entspricht
			if (event.locals.member && event.locals.member.displayName === user.displayName) {
				await db.update(members).set({ displayName }).where(eq(members.id, event.locals.member.id));
			}
			return { saved: 'Konto gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},

	password: async (event) => {
		const { user, session } = requireUser(event);
		const form = await event.request.formData();
		try {
			const current = raw(form, 'currentPassword');
			if (!(await verifySecret(user.passwordHash, current))) {
				throw new FormError('Das aktuelle Passwort ist falsch.');
			}
			const next = password(form, 'newPassword');
			await db
				.update(users)
				.set({ passwordHash: await hashSecret(next) })
				.where(eq(users.id, user.id));
			await invalidateUserSessions(user.id, session.id);
			return { saved: 'Passwort geändert. Andere Geräte wurden abgemeldet.' };
		} catch (e) {
			return formFail(e);
		}
	}
};
