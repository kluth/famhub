import { fail } from '@sveltejs/kit';
import { companyMode, companyUntil, setCompany } from '#lib/server/company.js';
import { recentRatings } from '#lib/server/ratings.js';
import { and, eq } from 'drizzle-orm';
import {
	disguised,
	levelOf,
	recognitionHealth,
	recognitionSummary
} from '#lib/server/biometrics.js';
import { noteText, parseLevel } from '#lib/biometrics.js';
import { endOfLocalDay, localTime } from '#lib/time.js';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { saveWarningSettings } from '#lib/server/warnings.js';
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
import { clearHome, searchHomeAddress, setHome } from '#lib/server/maps.js';
import { sttStatus } from '#lib/server/voice/stt.js';
import { encryptToken } from '#lib/server/google/crypto.js';
import { ElevenLabsError, elevenVoices, type ElevenVoice } from '#lib/server/voice/elevenlabs.js';
import { elevenKey, isSttProvider } from '#lib/server/voice/speech.js';
import { forgetSavedSpeech, speechStoreStats } from '#lib/server/voice/speech-store.js';
import { isTtsProvider, serverVoiceConfigured } from '#lib/server/voice/tts.js';
import { isWakeWord } from '#lib/voice/intents.js';
import { AiError, checkAiKey } from '#lib/server/voice/ai.js';
import { isAiModel } from '#lib/voice/ai.js';
import { isGreetStyle } from '#lib/greeting.js';
import { listFamilyMembers } from '#lib/server/families.js';
import {
	AI_SUBSCRIPTIONS,
	isClaudeToken,
	isCodexAuth,
	isSubscription,
	parseDeviceCode,
	parseGeminiCreds,
	subscriptionInfo,
	type AiSubscription
} from '#lib/ai-access.js';
import { checkSubscription, hasLogin, saveLogin } from '#lib/server/ai/access.js';
import { aiStatus } from '#lib/server/ai/usage.js';
import { expiryStage, formatUsd, tokenExpiry } from '#lib/ai-cost.js';
import {
	cancelDeviceLogin,
	deviceLogin,
	installProgram,
	programState,
	startDeviceLogin
} from '#lib/server/ai/cli.js';
import { STATES, isState } from '#lib/holidays.js';
import {
	holidaysFetchedAt,
	refreshSchoolHolidays,
	schoolHolidaysFor
} from '#lib/server/holidays.js';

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

/**
 * Wie viele Ferienzeiträume liegen fürs Bundesland vor? Das Bundesland frisch lesen: direkt nach
 * dem Speichern trägt die Anfrage noch den alten Stand der Familie.
 */
async function holidayStatus(familyId: string) {
	const [row] = await db
		.select({ state: families.state })
		.from(families)
		.where(eq(families.id, familyId));
	if (!row?.state) return null;
	return {
		count: (await schoolHolidaysFor(row.state)).length,
		fetchedAt: (await holidaysFetchedAt(row.state))?.toISOString() ?? null
	};
}

export const load: PageServerLoad = async (event) => {
	const { member, family } = requireFamilyMember(event);
	const parent = member.role === 'parent';
	return {
		// Eine gespeicherte Zone, die der Browser-Katalog nicht kennt (z. B. Etc/GMT-1), bleibt wählbar –
		// sonst stünde die erste Zone der Liste da und würde beim Speichern übernommen.
		timezones: TIMEZONES.has(family.timezone) ? [...TIMEZONES] : [family.timezone, ...TIMEZONES],
		states: STATES,
		holidays: parent ? await holidayStatus(family.id) : null,
		/** Haushaltsadresse – nur für Eltern sichtbar */
		homeAddress: parent ? family.homeAddress : null,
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
					eleven: family.voiceElevenKey ? await loadElevenVoices(family) : null,
					cacheSentences: family.voiceCacheSentences,
					/** Gespeicherte ElevenLabs-Ansagen: wie viele, wie groß, wie viel gespart */
					saved: await speechStoreStats(family.id)
				}
			: null,
		/** Anmeldung am Tablet per Gesicht / Stimme */
		signin: parent
			? {
					face: levelOf(family, 'face'),
					voice: levelOf(family, 'voice'),
					greet: family.greetOnFace,
					greetStyle: family.greetStyle,
					watch: family.faceWatch,
					gestures: family.gestures,
					voiceOn: family.voiceEnabled,
					ai:
						!!family.voiceAiKey ||
						(isSubscription(family.aiProvider) && hasLogin(family, family.aiProvider)),
					people: (await listFamilyMembers(family.id)).map((m) => ({
						id: m.id,
						name: m.displayName,
						teaseOk: m.teaseOk
					})),
					disguiseUntil: disguised(family) ? family.disguiseUntil!.toISOString() : null,
					ratings: await ratingsView(family.id),
					health: await recognitionView(family)
				}
			: null,
		/** Besuch oder Party am Tablet (P4) */
		company: parent
			? (() => {
					const c = companyMode(family);
					return c ? { mode: c.mode, until: localTime(c.until, family.timezone) } : null;
				})()
			: null,
		/** KI über ein Abo (offizielle Programme der Anbieter); Anmeldungen verlassen den Server nie */
		subscriptions: parent
			? {
					provider: family.aiProvider,
					hasApiKey: !!family.voiceAiKey,
					items: await Promise.all(
						AI_SUBSCRIPTIONS.map(async (sub) => ({
							value: sub.value,
							label: sub.label,
							company: sub.company,
							program: sub.program,
							pkg: sub.pkg,
							loggedIn: hasLogin(family, sub.value),
							state: await programState(sub.value)
						}))
					),
					device: deviceLogin(family.id)
				}
			: null,
		/** KI-Status: Nutzung, Kosten, Grenze, letzter Fehler, Ablauf des Claude-Tokens */
		aiStatus:
			parent &&
			(family.voiceAiKey ||
				(isSubscription(family.aiProvider) && hasLogin(family, family.aiProvider)))
				? aiStatusView(await aiStatus(family), family.aiProvider)
				: null,
		/** Freie Sätze verstehen (Claude); der Schlüssel selbst verlässt den Server nie */
		understanding: parent
			? {
					followUp: family.voiceFollowUp,
					hasKey: !!family.voiceAiKey,
					model: family.voiceAiModel
				}
			: null
	};
};

async function ratingsView(familyId: string) {
	const members = new Map((await listFamilyMembers(familyId)).map((m) => [m.id, m.displayName]));
	return (await recentRatings(familyId)).map((r) => ({
		subject: r.subject.slice(0, 80),
		answer: r.answer.slice(0, 160),
		value: r.value,
		who: r.memberId ? (members.get(r.memberId) ?? null) : null
	}));
}

function aiStatusView(st: Awaited<ReturnType<typeof aiStatus>>, provider: string) {
	const tokenEnd = provider === 'claude' && st.claudeTokenAt ? tokenExpiry(st.claudeTokenAt) : null;
	return {
		via: isSubscription(provider) ? subscriptionInfo(provider).label : 'Anthropic-Schlüssel',
		paid: !isSubscription(provider),
		calls: st.calls,
		failures: st.failures,
		cost: formatUsd(st.costMicros),
		capDollars: st.capCents ? Math.round(st.capCents / 100) : null,
		capReached: st.capReached,
		lastOkAt: st.lastOkAt?.toISOString() ?? null,
		lastError: st.lastError,
		lastErrorAt: st.lastErrorAt?.toISOString() ?? null,
		modelProblem: st.modelProblem,
		tokenEnd: tokenEnd?.toISOString() ?? null,
		tokenStage: tokenEnd ? expiryStage(tokenEnd, new Date()) : null
	};
}

export const actions: Actions = {
	/** Monatsgrenze für die KI-Kosten (ganze Dollar, leer = keine) */
	aiCap: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const text = raw(form, 'cap').trim();
		let cents: number | null = null;
		if (text) {
			const dollars = Number(text.replace(',', '.'));
			if (!Number.isFinite(dollars) || dollars < 1 || dollars > 1000) {
				return fail(400, {
					error: 'Bitte eine Grenze zwischen 1 und 1000 Dollar eintragen – oder leer lassen.',
					field: 'cap'
				});
			}
			cents = Math.round(dollars) * 100;
		}
		await db.update(families).set({ aiMonthlyCapCents: cents }).where(eq(families.id, family.id));
		return {
			saved: cents
				? `Grenze gespeichert: höchstens ${cents / 100} $ im Monat.`
				: 'Ohne Grenze gespeichert.'
		};
	},
	family: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const name = str(form, 'name', { label: 'Familienname', max: 60 });
			const timezone = str(form, 'timezone', { label: 'Zeitzone' });
			if (!TIMEZONES.has(timezone) && timezone !== family.timezone) {
				throw new FormError('Unbekannte Zeitzone.', 'timezone');
			}
			const stateValue = raw(form, 'state');
			if (stateValue && !isState(stateValue)) throw new FormError('Unbekanntes Bundesland.');
			const state = stateValue || null;
			// Schulstart-Liste (P8): eine Zeile je Punkt, ohne Feld bleibt sie
			const schoolStartList = form.has('schoolStartList')
				? raw(form, 'schoolStartList')
						.split('\n')
						.map((line) => line.trim().slice(0, 60))
						.filter(Boolean)
						.slice(0, 10)
				: undefined;
			await db
				.update(families)
				.set({ name, timezone, state, ...(schoolStartList ? { schoolStartList } : {}) })
				.where(eq(families.id, family.id));
			let note = '';
			if (state && state !== family.state) {
				try {
					const count = await refreshSchoolHolidays(state);
					note = count === 1 ? ' 1 Ferienzeitraum geladen.' : ` ${count} Ferienzeiträume geladen.`;
				} catch (e) {
					console.warn('Schulferien konnten nicht geladen werden', e);
					note =
						' Die Schulferien konnten gerade nicht geladen werden – FamHub versucht es später selbst.';
				}
			}
			publish(family.id, 'family');
			publish(family.id, 'calendar');
			publish(family.id, 'morning');
			return { saved: `Familieneinstellungen gespeichert.${note}` };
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

	/** Verkleidungstag: heute erkennt das Gesicht niemanden (Fasching, Halloween) */
	disguise: async (event) => {
		const { family } = requireParent(event);
		const on = (await event.request.formData()).get('on') === 'true';
		const until = on ? endOfLocalDay(new Date(), family.timezone) : null;
		await db.update(families).set({ disguiseUntil: until }).where(eq(families.id, family.id));
		publish(family.id, 'family');
		return {
			saved: on
				? 'Verkleidungstag bis heute Abend: Das Gesicht meldet niemanden an.'
				: 'Verkleidungstag beendet.'
		};
	},

	/** „Wir haben Besuch“ / Party: bis zu einer Uhrzeit (heute oder nachts) */
	company: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const mode = form.get('mode');
		if (mode === 'end') {
			await setCompany(family, 'visitors', null);
			await setCompany(family, 'party', null);
			return { saved: 'Besuch und Party beendet – das Tablet zeigt wieder alles.' };
		}
		if (mode !== 'visitors' && mode !== 'party') return fail(400, { error: 'Unbekannte Art.' });
		const time = form.get('until');
		const until = companyUntil(mode, family, {
			time: typeof time === 'string' && /^\d{2}:\d{2}$/.test(time) ? time : null
		});
		await setCompany(family, mode === 'party' ? 'visitors' : 'party', null);
		await setCompany(family, mode, until);
		const at = localTime(until, family.timezone);
		return {
			saved:
				mode === 'party'
					? `Party bis ${at}: Kamera aus, das Tablet zeigt nur Uhr, Timer, Ablauf und Witze.`
					: `Besuch bis ${at}: keine Namen, Medizin, Punkte, Abwesenheiten und Nachrichten am Tablet.`
		};
	},

	signin: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const faceLevel = parseLevel(form.get('faceLevel'));
		const voiceIdLevel = parseLevel(form.get('voiceIdLevel'));
		const greetOnFace = form.get('greetOnFace') === 'on';
		const faceWatch = form.get('faceWatch') === 'on';
		const gestures = form.get('gestures') === 'on';
		const style = form.get('greetStyle');
		const greetStyle = isGreetStyle(style) ? style : 'nice';
		const teased = new Set(form.getAll('teaseOk').map(String));
		const people = await listFamilyMembers(family.id);
		await db.transaction(async (tx) => {
			await tx
				.update(families)
				.set({ faceLevel, voiceIdLevel, greetOnFace, faceWatch, gestures, greetStyle })
				.where(eq(families.id, family.id));
			for (const m of people) {
				const teaseOk = teased.has(m.id);
				if (m.teaseOk !== teaseOk) {
					await tx
						.update(members)
						.set({ teaseOk })
						.where(and(eq(members.id, m.id), eq(members.familyId, family.id)));
				}
			}
		});
		publish(family.id, 'family');
		publish(family.id, 'members');
		return { saved: 'Anmeldung am Tablet gespeichert.' };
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
				.set({
					voiceEnabled: enabled,
					voiceWakeWord: wakeWord,
					whisperAtNight: form.get('whisperAtNight') === 'on'
				})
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
					voiceElevenVoice: voice || null,
					// Nur ändern, wenn das Häkchen zu sehen war (also ElevenLabs eingerichtet ist)
					...(form.has('cacheSentencesShown')
						? { voiceCacheSentences: raw(form, 'cacheSentences') === 'on' }
						: {})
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

	understanding: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const model = raw(form, 'aiModel');
			if (!isAiModel(model)) throw new FormError('Unbekanntes Modell.', 'aiModel');
			const followUp = form.get('followUp') === 'on';
			const newKey = raw(form, 'aiKey').trim();
			let sealed = family.voiceAiKey;
			if (newKey) {
				if (!/^[\x21-\x7e]{20,300}$/.test(newKey)) {
					throw new FormError('Der API-Schlüssel sieht nicht vollständig aus.', 'aiKey');
				}
				try {
					await checkAiKey(newKey, model);
				} catch (e) {
					if (e instanceof AiError) throw new FormError(e.message, 'aiKey');
					throw e;
				}
				sealed = await encryptToken(newKey);
			}
			await db
				.update(families)
				.set({
					voiceFollowUp: followUp,
					voiceAiKey: sealed,
					voiceAiModel: model,
					// Neues Modell oder neuer Schlüssel: alter Hinweis gilt nicht mehr
					...(model !== family.voiceAiModel || newKey ? { aiModelProblem: null } : {})
				})
				.where(eq(families.id, family.id));
			publish(family.id, 'family');
			return {
				saved: newKey
					? 'Anthropic-Schlüssel geprüft und gespeichert. Das Tablet versteht jetzt freie Sätze.'
					: 'Gespeichert.'
			};
		} catch (e) {
			return formFail(e);
		}
	},

	aiProvider: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const provider = raw(form, 'aiProvider');
		if (provider !== 'api' && !isSubscription(provider)) {
			return formFail(new FormError('Unbekannter Zugang.', 'aiProvider'));
		}
		await db.update(families).set({ aiProvider: provider }).where(eq(families.id, family.id));
		publish(family.id, 'family');
		if (provider === 'api') {
			return {
				saved: family.voiceAiKey
					? 'Gespeichert: FamHub nutzt den Anthropic-API-Schlüssel.'
					: 'Gespeichert: ohne Abo und ohne Schlüssel versteht das Tablet mit Regeln.'
			};
		}
		const info = subscriptionInfo(provider);
		return {
			saved: hasLogin(family, provider)
				? `Gespeichert: FamHub nutzt jetzt ${info.label} über ${info.program}.`
				: `Gespeichert. Melde dich unten bei ${info.company} an – bis dahin gilt ${family.voiceAiKey ? 'der API-Schlüssel' : 'die Regel-Erkennung'}.`
		};
	},

	aiInstall: async (event) => {
		requireParent(event);
		const form = await event.request.formData();
		const provider = raw(form, 'provider');
		if (!isSubscription(provider)) return formFail(new FormError('Unbekanntes Programm.'));
		installProgram(provider);
		return {
			saved: `${subscriptionInfo(provider).program} wird installiert – das dauert ein bis zwei Minuten.`
		};
	},

	aiLogin: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const provider = raw(form, 'provider');
		if (!isSubscription(provider)) return formFail(new FormError('Unbekanntes Programm.'));
		const info = subscriptionInfo(provider);
		try {
			if (!(await programState(provider)).installed) {
				throw new FormError(`Bitte zuerst ${info.program} installieren.`);
			}
			if (provider === 'chatgpt') {
				const login = await startDeviceLogin(
					family.id,
					parseDeviceCode,
					isCodexAuth,
					async (auth) => {
						await saveLogin(family.id, 'chatgpt', auth);
						publish(family.id, 'family');
					}
				).catch((e: unknown) => {
					if (e instanceof Error && e.message === 'missing') {
						throw new FormError(`Bitte zuerst ${info.program} installieren.`);
					}
					throw e;
				});
				if (!login.url) {
					throw new FormError(login.error ?? 'Codex hat keinen Anmeldecode geliefert.');
				}
				// Link und Code zeigt die Karte selbst, bis die Anmeldung fertig ist
				return { deviceStarted: true };
			}
			const input = raw(form, 'credential').trim();
			let plain: string;
			if (provider === 'claude') {
				if (!isClaudeToken(input)) {
					throw new FormError(
						'Das sieht nicht wie ein Token aus `claude setup-token` aus (beginnt mit sk-ant-oat).',
						'credential'
					);
				}
				plain = input;
			} else {
				const creds = parseGeminiCreds(input);
				if (!creds) {
					throw new FormError(
						'Bitte den ganzen Inhalt von oauth_creds.json einfügen (mit refresh_token).',
						'credential'
					);
				}
				plain = creds;
			}
			// Erst prüfen, dann speichern
			const sealed = await encryptToken(plain);
			const column = { claude: 'aiClaudeToken', gemini: 'aiGeminiAuth' } as const;
			const check = await checkSubscription({
				...family,
				aiProvider: provider,
				[column[provider]]: sealed
			});
			if (!check.ok) throw new FormError(check.message, 'credential');
			await saveLogin(family.id, provider, plain);
			publish(family.id, 'family');
			return { saved: `Angemeldet. ${check.text}` };
		} catch (e) {
			return formFail(e);
		}
	},

	aiCheck: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const provider = raw(form, 'provider');
		if (!isSubscription(provider)) return formFail(new FormError('Unbekanntes Programm.'));
		const check = await checkSubscription({ ...family, aiProvider: provider });
		return check.ok ? { saved: check.text } : formFail(new FormError(check.message));
	},

	aiLogout: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		const provider = raw(form, 'provider') as AiSubscription;
		if (!isSubscription(provider)) return formFail(new FormError('Unbekanntes Programm.'));
		if (provider === 'chatgpt') cancelDeviceLogin(family.id);
		await saveLogin(family.id, provider, null);
		publish(family.id, 'family');
		return {
			saved: `Bei ${subscriptionInfo(provider).company} abgemeldet. Die Anmeldung ist gelöscht.`
		};
	},

	forgetAiKey: async (event) => {
		const { family } = requireParent(event);
		await db.update(families).set({ voiceAiKey: null }).where(eq(families.id, family.id));
		publish(family.id, 'family');
		return { saved: 'Anthropic-Schlüssel gelöscht. Das Tablet versteht wieder nur mit Regeln.' };
	},

	/** Gespeicherte ElevenLabs-Ansagen löschen (z. B. nach einem Stimmwechsel) */
	forgetSpeech: async (event) => {
		const { family } = requireParent(event);
		const n = await forgetSavedSpeech(family.id);
		return {
			saved:
				n === 0
					? 'Es waren keine Ansagen gespeichert.'
					: n === 1
						? 'Eine gespeicherte Ansage gelöscht.'
						: `${n} gespeicherte Ansagen gelöscht.`
		};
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

	searchHome: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const homeQuery = str(form, 'homeQuery', { label: 'Adresse', min: 3, max: 160 });
			if (!searchLimiter.consume(`geo:${event.locals.user?.id}`)) {
				throw new FormError('Zu viele Suchanfragen. Bitte kurz warten.');
			}
			let homeResults;
			try {
				homeResults = await searchHomeAddress(family, homeQuery);
			} catch {
				throw new FormError(
					'Die Adresssuche ist gerade nicht erreichbar. Bitte später erneut versuchen.'
				);
			}
			return { homeQuery, homeResults };
		} catch (e) {
			return formFail(e);
		}
	},

	setHome: async (event) => {
		const { family } = requireParent(event);
		const form = await event.request.formData();
		try {
			const address = str(form, 'address', { label: 'Adresse', max: 200 });
			const lat = optionalNumber(form, 'lat', { min: -90, max: 90, label: 'Breitengrad' });
			const lon = optionalNumber(form, 'lon', { min: -180, max: 180, label: 'Längengrad' });
			if (lat === null || lon === null) throw new FormError('Koordinaten fehlen.');
			const city = raw(form, 'city').trim().slice(0, 120) || null;
			await setHome(family, { address, lat, lon, city });
			return { saved: `Adresse „${address}“ gespeichert.` };
		} catch (e) {
			return formFail(e);
		}
	},

	clearHome: async (event) => {
		const { family } = requireParent(event);
		await clearHome(family.id);
		return { saved: 'Adresse entfernt.' };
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

	warnings: async (event) => {
		const { family } = requireParent(event);
		await saveWarningSettings(family.id, await event.request.formData());
		return { saved: 'Gespeichert.' };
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
				throw new FormError('Das aktuelle Passwort ist falsch.', 'currentPassword');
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

/** Erkennung im Blick: Hinweise „neu einlernen“ und Treffer der letzten 30 Tage je Person */
async function recognitionView(family: Family) {
	const [notes, summary, people] = await Promise.all([
		recognitionHealth(family),
		recognitionSummary(family.id),
		listFamilyMembers(family.id)
	]);
	const name = (id: string | null) => people.find((p) => p.id === id)?.displayName ?? null;
	return {
		notes: notes.map((n) => ({
			memberId: n.memberId,
			kind: n.kind,
			text: noteText(n, name(n.memberId) ?? 'Jemand')
		})),
		rows: summary
			.filter((r) => r.memberId && name(r.memberId))
			.map((r) => ({
				name: name(r.memberId)!,
				kind: r.kind === 'voice' ? 'Stimme' : 'Gesicht',
				tries: r.tries,
				ok: r.ok,
				learned: r.learned,
				avg: r.avg
			}))
			.sort((a, b) => a.name.localeCompare(b.name, 'de') || a.kind.localeCompare(b.kind))
	};
}
