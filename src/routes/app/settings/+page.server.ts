import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { families, members, users, type Family } from '#lib/server/db/schema.js';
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
import { encryptToken } from '#lib/server/google/crypto.js';
import { ElevenLabsError, elevenVoices, type ElevenVoice } from '#lib/server/voice/elevenlabs.js';
import { elevenKey, isSttProvider } from '#lib/server/voice/speech.js';
import { isTtsProvider, serverVoiceConfigured } from '#lib/server/voice/tts.js';
import { isWakeWord } from '#lib/voice/intents.js';

const TIMEZONES = new Set(Intl.supportedValuesOf('timeZone'));
const searchLimiter = new RateLimiter(30, 5 * 60 * 1000);

/** Stimmenliste je Familie kurz merken – sonst fragt jeder Seitenaufruf bei ElevenLabs an */
const voiceCache = new Map<string, { at: number; voices: ElevenVoice[] }>();
const VOICE_CACHE_MS = 10 * 60_000;

async function loadElevenVoices(family: Family) {
	const cached = voiceCache.get(family.id);
	if (cached && Date.now() - cached.at < VOICE_CACHE_MS)
		return { voices: cached.voices, error: null };
	const key = await elevenKey(family);
	if (!key) return { voices: [], error: 'Der gespeicherte Schlüssel lässt sich nicht lesen.' };
	try {
		const voices = await elevenVoices(key);
		voiceCache.set(family.id, { at: Date.now(), voices });
		return { voices, error: null };
	} catch (e) {
		if (!(e instanceof ElevenLabsError)) throw e;
		return { voices: [], error: e.message };
	}
}

const VOICE_ID = /^[\w-]{1,64}$/;

export const load: PageServerLoad = async (event) => {
	const { member, family } = requireFamilyMember(event);
	const parent = member.role === 'parent';
	return {
		timezones: [...TIMEZONES],
		/** Whisper-Dienst für die Sprachsteuerung (nur für Eltern interessant) */
		stt: parent ? await sttStatus() : null,
		/** Spracherkennung und -ausgabe; der Schlüssel selbst verlässt den Server nie */
		speech: parent
			? {
					stt: family.voiceStt,
					tts: family.voiceTts,
					serverVoice: serverVoiceConfigured(),
					hasKey: !!family.voiceElevenKey,
					voice: family.voiceElevenVoice,
					eleven: family.voiceElevenKey ? await loadElevenVoices(family) : null
				}
			: null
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

	speech: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const stt = raw(form, 'stt');
			const tts = raw(form, 'tts');
			if (!isSttProvider(stt)) throw new FormError('Unbekannte Spracherkennung.', 'stt');
			if (!isTtsProvider(tts)) throw new FormError('Unbekannte Sprachausgabe.', 'tts');
			const newKey = raw(form, 'elevenKey').trim();
			let sealed = family.voiceElevenKey;
			let voices: ElevenVoice[] | null = null;
			if (newKey) {
				if (!/^[\x21-\x7e]{10,200}$/.test(newKey)) {
					throw new FormError('Der API-Schlüssel sieht nicht vollständig aus.', 'elevenKey');
				}
				try {
					voices = await elevenVoices(newKey);
				} catch (e) {
					if (e instanceof ElevenLabsError) throw new FormError(e.message, 'elevenKey');
					throw e;
				}
				sealed = await encryptToken(newKey);
				voiceCache.set(family.id, { at: Date.now(), voices });
			}
			if ((stt === 'elevenlabs' || tts === 'elevenlabs') && !sealed) {
				throw new FormError('Für ElevenLabs fehlt noch der API-Schlüssel.', 'elevenKey');
			}
			let voice = raw(form, 'elevenVoice') || family.voiceElevenVoice || '';
			if (tts === 'elevenlabs' && !voice) {
				voices ??= (await loadElevenVoices({ ...family, voiceElevenKey: sealed })).voices;
				voice = voices[0]?.id ?? '';
				if (!voice) {
					throw new FormError(
						'Im ElevenLabs-Konto ist keine Stimme zu finden. Bitte dort eine Stimme hinzufügen.',
						'elevenVoice'
					);
				}
			}
			if (voice && !VOICE_ID.test(voice)) throw new FormError('Unbekannte Stimme.', 'elevenVoice');
			await db
				.update(families)
				.set({
					voiceStt: stt,
					voiceTts: tts,
					voiceElevenKey: sealed,
					voiceElevenVoice: voice || null
				})
				.where(eq(families.id, family.id));
			publish(family.id, 'family');
			return {
				saved: newKey
					? 'ElevenLabs-Schlüssel geprüft und gespeichert.'
					: 'Spracherkennung und Sprachausgabe gespeichert.'
			};
		} catch (e) {
			return formFail(e);
		}
	},

	forgetElevenKey: async (event) => {
		const { family } = requireParent(event);
		await db
			.update(families)
			.set({
				voiceElevenKey: null,
				voiceElevenVoice: null,
				voiceStt: 'server',
				voiceTts: family.voiceTts === 'elevenlabs' ? 'server' : family.voiceTts
			})
			.where(eq(families.id, family.id));
		voiceCache.delete(family.id);
		publish(family.id, 'family');
		return { saved: 'ElevenLabs-Schlüssel gelöscht.' };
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
