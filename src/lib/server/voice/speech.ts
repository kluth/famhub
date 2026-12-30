/**
 * Welche Dienste erkennen und sprechen für eine Familie – und was darf das Tablet vorlesen?
 */
import type { Family } from '../db/schema.js';
import { decryptToken } from '../google/crypto.js';
import { VOICE_PHRASES } from '#lib/voice/phrases.js';
import { ElevenLabsError, elevenTranscribe, keyterms } from './elevenlabs.js';
import { cleanTranscript, SttError, sttConfigured, transcribe } from './stt.js';
import {
	isTtsProvider,
	serverVoiceConfigured,
	synthesize,
	TtsError,
	type Speech,
	type SpeechStore,
	type TtsConfig
} from './tts.js';

export const STT_PROVIDERS = ['server', 'elevenlabs'] as const;
export type SttProvider = (typeof STT_PROVIDERS)[number];

export function isSttProvider(value: unknown): value is SttProvider {
	return STT_PROVIDERS.includes(value as SttProvider);
}

type VoiceFamily = Pick<Family, 'voiceStt' | 'voiceTts' | 'voiceElevenKey' | 'voiceElevenVoice'> &
	Partial<Pick<Family, 'voiceCacheSentences'>>;

const FIXED = new Set<string>(Object.values(VOICE_PHRASES));
const TTL_MS = 10 * 60_000;
const PER_DEVICE = 20;
const DEVICES = 200;

/** Letzte Antworten je Tablet: Text → gültig bis */
const recent = new Map<string, Map<string, number>>();

/** Merkt sich eine Antwort des Servers, damit das Tablet sie vorlesen lassen darf. */
export function rememberSpoken(deviceId: string, text: string, now = Date.now()) {
	if (!text) return;
	let texts = recent.get(deviceId);
	if (!texts) {
		texts = new Map();
		recent.set(deviceId, texts);
		if (recent.size > DEVICES) recent.delete(recent.keys().next().value as string);
	}
	texts.delete(text);
	texts.set(text, now + TTL_MS);
	if (texts.size > PER_DEVICE) texts.delete(texts.keys().next().value as string);
}

/** Feste Ansage oder eine eigene, noch frische Antwort des Servers? */
export function maySpeak(deviceId: string, text: string, now = Date.now()): boolean {
	if (FIXED.has(text)) return true;
	const until = recent.get(deviceId)?.get(text);
	return until !== undefined && until > now;
}

/** Nur für Tests */
export function forgetSpoken() {
	recent.clear();
}

export async function elevenKey(family: VoiceFamily): Promise<string | null> {
	if (!family.voiceElevenKey) return null;
	try {
		return await decryptToken(family.voiceElevenKey);
	} catch (e) {
		console.warn('Sprachsteuerung: ElevenLabs-Schlüssel nicht lesbar', e);
		return null;
	}
}

function elevenSpeaks(family: VoiceFamily) {
	return family.voiceTts === 'elevenlabs' && !!family.voiceElevenKey && !!family.voiceElevenVoice;
}

function elevenHears(family: VoiceFamily) {
	return family.voiceStt === 'elevenlabs' && !!family.voiceElevenKey;
}

/** Erkennt der Server Sprache (Whisper oder ElevenLabs)? Sonst nur Browser-Erkennung. */
export function serverHears(family: VoiceFamily): boolean {
	return elevenHears(family) || sttConfigured();
}

/** Liefert der Server Audio, oder spricht das Tablet selbst? */
export function serverSpeaks(family: VoiceFamily): boolean {
	if (family.voiceTts === 'tablet' || !isTtsProvider(family.voiceTts)) return false;
	return elevenSpeaks(family) || serverVoiceConfigured();
}

/**
 * Aufnahme → Text. Mit ElevenLabs, falls gewählt; fällt das aus, übernimmt Whisper (wenn
 * eingerichtet). Wirft SttError, wenn nichts klappt.
 */
export async function transcribeFor(
	family: VoiceFamily,
	audio: Blob,
	hints: { prompt: string; terms: string[] }
): Promise<string> {
	const key = elevenHears(family) ? await elevenKey(family) : null;
	if (key) {
		try {
			return cleanTranscript(await elevenTranscribe(key, audio, keyterms(hints.terms)));
		} catch (e) {
			if (!(e instanceof ElevenLabsError)) throw e;
			if (!sttConfigured()) throw new SttError(e.message);
			console.warn('Spracherkennung (ElevenLabs), weiter mit Whisper:', e.message);
		}
	}
	return transcribe(audio, hints.prompt);
}

/**
 * Stimmen in der Reihenfolge, in der sie versucht werden: ElevenLabs (falls gewählt), danach
 * die Server-Stimme als Ersatz. Leer = das Tablet spricht selbst. Mit `store` werden
 * ElevenLabs-Ansagen gespeichert und wiederverwendet.
 */
export async function speechChain(family: VoiceFamily, store?: SpeechStore): Promise<TtsConfig[]> {
	if (!serverSpeaks(family)) return [];
	const chain: TtsConfig[] = [];
	const key = elevenSpeaks(family) ? await elevenKey(family) : null;
	if (key && family.voiceElevenVoice) {
		chain.push({
			provider: 'elevenlabs',
			key,
			voice: family.voiceElevenVoice,
			...(store ? { store, sentences: family.voiceCacheSentences ?? true } : {})
		});
	}
	if (serverVoiceConfigured()) chain.push({ provider: 'server' });
	return chain;
}

/** Versucht die Stimmen der Reihe nach. Wirft den letzten Fehler, wenn keine klappt. */
export async function speakWith(
	chain: TtsConfig[],
	text: string,
	speed = 1
): Promise<Speech & { provider: TtsConfig['provider'] }> {
	let last: unknown = new TtsError('Keine Stimme eingerichtet.');
	for (const config of chain) {
		try {
			return { ...(await synthesize(config, text, speed)), provider: config.provider };
		} catch (e) {
			if (!(e instanceof TtsError)) throw e;
			console.warn(`Sprachausgabe (${config.provider}):`, e.message);
			last = e;
		}
	}
	throw last;
}
