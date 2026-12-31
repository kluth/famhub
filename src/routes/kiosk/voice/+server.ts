import { localTime } from '#lib/time.js';
import { nightEndToday } from '#lib/server/time-profile.js';
import { effectiveProfile, normalizeProfile } from '#lib/device-profile.js';
import { isCommandId } from '#lib/voice/commands.js';
import { daySleep } from '#lib/server/shifts.js';
import { quietState } from '#lib/server/quiet.js';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { rememberSpoken, transcribeFor } from '#lib/server/voice/speech.js';
import { SttError } from '#lib/server/voice/stt.js';
import { learnFromTurn } from '#lib/server/voice/dictionary.js';
import {
	handleTranscript,
	sttPrompt,
	sttTerms,
	voiceContext,
	type VoicePending
} from '#lib/server/voice/handle.js';
import type { VoiceIntent } from '#lib/voice/intents.js';
import { identifySpeaker } from '#lib/server/voice/speaker.js';
import { speechChunks } from '#lib/voice/say.js';
import { hourIn, isNightHour } from '#lib/time.js';

/** Max. 40 Sprachbefehle je Tablet in 5 Minuten */
const limiter = new RateLimiter(40, 5 * 60 * 1000);
// 12 s Sprache (16 kHz, 16 bit) sind ~400 KB; BODY_SIZE_LIMIT im Container ist 1 MB
const MAX_AUDIO_BYTES = 900 * 1024;
const MAX_TEXT = 500;

const INTENT_KINDS = new Set<VoiceIntent['kind']>([
	'help',
	'cancel',
	'thanks',
	'repeat',
	'greet',
	'navigate',
	'time',
	'date',
	'weather',
	'meal',
	'agenda',
	'waste',
	'countdown',
	'points',
	'chores.list',
	'chores.done',
	'shopping.add',
	'shopping.read',
	'timer',
	'unknown'
]);

/** Die offene Rückfrage kommt vom Tablet zurück – nur die erwartete Form zulassen. */
function parsePending(value: unknown): VoicePending | null {
	try {
		const raw: unknown =
			typeof value === 'string' && value.length < 4000 ? (JSON.parse(value) as unknown) : value;
		if (!raw || typeof raw !== 'object') return null;
		const p = raw as Record<string, unknown>;
		// Ja/Nein-Rückfrage: was eingetragen wird, merkt sich der Server selbst
		if (
			p.need === 'confirm' &&
			(p.action === 'mealplan' ||
				p.action === 'mealshop' ||
				p.action === 'absence' ||
				p.action === 'event' ||
				p.action === 'picnic' ||
				p.action === 'bill')
		) {
			return { need: 'confirm', action: p.action };
		}
		if (p.need === 'hunt') return { need: 'hunt' };
		// Befehl wartet auf Angaben: nur bekannte Befehle und einfache Werte
		if (p.need === 'params' && typeof p.id === 'string' && isCommandId(p.id)) {
			const params: Record<string, string | number> = {};
			const given = p.params && typeof p.params === 'object' ? p.params : {};
			for (const [k, v] of Object.entries(given).slice(0, 8)) {
				if (!/^[a-z]{1,12}$/.test(k)) continue;
				if (typeof v === 'number' && Number.isFinite(v)) params[k] = v;
				else if (typeof v === 'string' && v.length <= 200) params[k] = v;
			}
			return {
				need: 'params',
				id: p.id,
				params,
				speakerId: typeof p.speakerId === 'string' ? p.speakerId : null
			};
		}
		if (p.need === 'command' && typeof p.speakerId === 'string') {
			return { need: 'command', speakerId: p.speakerId };
		}
		const intent = p.intent as { kind?: unknown } | undefined;
		if (p.need === 'speaker' && intent && INTENT_KINDS.has(intent.kind as VoiceIntent['kind'])) {
			const i = intent as VoiceIntent;
			// Nur Rückfragen, die der Server auch stellt
			if (i.kind === 'chores.done' && Array.isArray(i.choreIds)) {
				return {
					need: 'speaker',
					intent: {
						kind: 'chores.done',
						choreIds: i.choreIds.filter((x) => typeof x === 'string').slice(0, 3)
					}
				};
			}
			if (i.kind === 'countdown' && i.target?.kind === 'birthday') {
				return {
					need: 'speaker',
					intent: { kind: 'countdown', target: { kind: 'birthday', memberId: null } }
				};
			}
		}
	} catch {
		// ungültig → ignorieren
	}
	return null;
}

/**
 * Sprachbefehl vom Tablet: Aufnahme (WAV, multipart) oder schon erkannter Text (JSON,
 * z. B. aus der Browser-Spracherkennung). Antwortet mit dem Text zum Vorlesen.
 */
export const POST: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	if (!family.voiceEnabled) error(403, 'Die Sprachsteuerung ist ausgeschaltet.');
	// Geräteprofil (P14): Mikro aus oder Nachtruhe an diesem Tablet
	const live = effectiveProfile(
		normalizeProfile(device.profile),
		localTime(new Date(), family.timezone)
	);
	// Befehl vom Handy (Fernbedienung, getippt) braucht kein Mikro – nur nicht in der Nachtruhe
	const fromPhone =
		(event.request.headers.get('content-type') ?? '').startsWith('application/json') &&
		(
			(await event.request
				.clone()
				.json()
				.catch(() => ({}))) as { via?: unknown }
		).via === 'remote';
	if (!live.mic && !(fromPhone && !live.night))
		error(403, 'Das Mikro ist an diesem Tablet gerade aus.');
	/** Antwort ans Tablet; den Text darf es danach vorlesen lassen (/kiosk/voice/speech) */
	// Nachts nur auf dem Bildschirm antworten (Kinder schlafen)
	// … und tagsüber, wenn jemand nach dem Nachtdienst schläft (P16)
	const quiet =
		(family.whisperAtNight &&
			isNightHour(
				hourIn(new Date(), family.timezone),
				family.nightStart,
				await nightEndToday(family)
			)) ||
		!!(await daySleep(family)) ||
		!!(await quietState(family));
	const reply = (body: { say: string } & Record<string, unknown>, init?: ResponseInit) => {
		if (quiet) return json({ ...body, quiet: true }, init);
		for (const part of speechChunks(body.say)) rememberSpoken(device.id, part);
		return json(body, init);
	};
	if (!limiter.consume(device.id)) {
		return reply(
			{
				transcript: '',
				say: 'Moment, nicht so schnell. Versuch es gleich noch einmal.',
				understood: false
			},
			{ status: 429 }
		);
	}

	const type = event.request.headers.get('content-type') ?? '';
	const ctx = await voiceContext(family, device);
	let transcript = '';
	let pending: VoicePending | null = null;
	let followUp = false;

	if (type.startsWith('multipart/form-data')) {
		const form = await event.request.formData();
		const audio = form.get('audio');
		pending = parsePending(form.get('pending'));
		followUp = form.get('followUp') === '1';
		if (!(audio instanceof Blob) || audio.size === 0) error(400, 'Aufnahme fehlt');
		if (audio.size > MAX_AUDIO_BYTES) error(413, 'Aufnahme zu lang');
		// Wer spricht? Läuft parallel zur Spracherkennung (nur wenn Stimmen eingelernt sind)
		const speaking = identifySpeaker(family, audio);
		try {
			transcript = await transcribeFor(family, audio, {
				prompt: sttPrompt(ctx),
				terms: sttTerms(ctx)
			});
			const speakerId = await speaking;
			ctx.voiceSpeaker = ctx.members.find((m) => m.id === speakerId) ?? null;
		} catch (e) {
			if (!(e instanceof SttError)) throw e;
			console.warn('Sprachsteuerung:', e.message);
			return reply(
				{
					transcript: '',
					say: 'Die Spracherkennung ist gerade nicht erreichbar. Bitte später noch einmal.',
					understood: false
				},
				{ status: 503 }
			);
		}
	} else if (type.startsWith('application/json')) {
		const body = (await event.request.json().catch(() => ({}))) as {
			text?: unknown;
			pending?: unknown;
			followUp?: unknown;
		};
		transcript = typeof body.text === 'string' ? body.text.slice(0, MAX_TEXT) : '';
		pending = parsePending(body.pending);
		followUp = body.followUp === true;
	} else {
		error(415, 'Aufnahme oder JSON erwartet');
	}

	const result = await handleTranscript(ctx, transcript, pending, { followUp });
	// Familien-Wörterbuch (P14): aus „nicht verstanden – anders gesagt“ lernen
	if (!result.silent)
		await learnFromTurn(family.id, device.id, transcript, result.understood !== false);
	return reply(result);
};
