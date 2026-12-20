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
import { publish } from '#lib/server/events.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { searchLocation } from '#lib/server/weather.js';
import { sttStatus } from '#lib/server/voice/stt.js';
import { isWakeWord } from '#lib/voice/intents.js';

const TIMEZONES = new Set(Intl.supportedValuesOf('timeZone'));
const searchLimiter = new RateLimiter(30, 5 * 60 * 1000);

export const load: PageServerLoad = async (event) => {
	const { member } = requireFamilyMember(event);
	return {
		timezones: [...TIMEZONES],
		/** Whisper-Dienst für die Sprachsteuerung (nur für Eltern interessant) */
		stt: member.role === 'parent' ? await sttStatus() : null
	};
};

export const actions: Actions = {
	family: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const name = str(form, 'name', { label: 'Familienname', max: 60 });
			const timezone = str(form, 'timezone', { label: 'Zeitzone' });
			if (!TIMEZONES.has(timezone)) throw new FormError('Unbekannte Zeitzone.');
			await db.update(families).set({ name, timezone }).where(eq(families.id, family.id));
			publish(family.id, 'family');
			return { saved: 'Familieneinstellungen gespeichert.' };
		} catch (e) {
			return formFail(e);
		}
	},

	searchLocation: async (event) => {
		requireParent(event);
		const form = await event.request.formData();
		try {
			const query = str(form, 'query', { label: 'Ort', min: 2, max: 80 });
			if (!searchLimiter.consume(`geo:${event.locals.user?.id}`)) {
				throw new FormError('Zu viele Suchanfragen. Bitte kurz warten.');
			}
			let results;
			try {
				results = await searchLocation(query);
			} catch {
				throw new FormError(
					'Die Ortssuche ist gerade nicht erreichbar. Bitte später erneut versuchen.'
				);
			}
			return { query, results };
		} catch (e) {
			return formFail(e);
		}
	},

	setLocation: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const locationName = str(form, 'locationName', { label: 'Ort', max: 120 });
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
			if (latitude === null || longitude === null) throw new FormError('Koordinaten fehlen.');
			const tz = raw(form, 'timezone');
			await db
				.update(families)
				.set({
					locationName,
					latitude,
					longitude,
					...(TIMEZONES.has(tz) ? { timezone: tz } : {})
				})
				.where(eq(families.id, family.id));
			publish(family.id, 'family');
			return { saved: `Standort „${locationName}“ gespeichert.` };
		} catch (e) {
			return formFail(e);
		}
	},

	voice: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const wakeWord = raw(form, 'wakeWord');
			if (!isWakeWord(wakeWord)) throw new FormError('Unbekanntes Aktivierungswort.');
			const enabled = form.get('enabled') === 'on';
			await db
				.update(families)
				.set({ voiceEnabled: enabled, voiceWakeWord: wakeWord })
				.where(eq(families.id, family.id));
			publish(family.id, 'family');
			return {
				saved: enabled
					? 'Sprachsteuerung eingeschaltet. Das Tablet fragt gleich nach dem Mikrofon.'
					: 'Sprachsteuerung ausgeschaltet.'
			};
		} catch (e) {
			return formFail(e);
		}
	},

	clearLocation: async (event) => {
		const { family } = requireParent(event);
		await db
			.update(families)
			.set({ locationName: null, latitude: null, longitude: null })
			.where(eq(families.id, family.id));
		publish(family.id, 'family');
		return { saved: 'Standort entfernt.' };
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
