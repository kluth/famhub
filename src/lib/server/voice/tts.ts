/**
 * Sprachausgabe für die Antworten am Tablet.
 *
 * - server: Piper-Stimme im Whisper-Dienst (speaches, OpenAI-kompatibel /v1/audio/speech)
 * - elevenlabs: ElevenLabs mit dem Schlüssel der Familie (siehe elevenlabs.ts)
 * - tablet: das Tablet spricht selbst (Fully Kiosk bzw. Browser), der Server liefert nichts
 *
 * Adressen und Modell kommen aus der Server-Konfiguration, der Schlüssel aus der Datenbank.
 */
import { createHash } from 'node:crypto';
import { VOICE_STT_URL, VOICE_TTS_MODEL } from '$app/env/private';
import { ELEVEN_TTS_MODEL, ElevenLabsError, elevenSpeech } from './elevenlabs.js';
import { ensureModel, isMissingModel } from './stt.js';
import { SPEECH_CHUNK, speechSentences } from '#lib/voice/say.js';
import { joinMp3 } from '#lib/voice/mp3.js';

export const TTS_PROVIDERS = ['server', 'elevenlabs', 'tablet'] as const;
export type TtsProvider = (typeof TTS_PROVIDERS)[number];

export function isTtsProvider(value: unknown): value is TtsProvider {
	return TTS_PROVIDERS.includes(value as TtsProvider);
}

/**
 * Dauerhafter Speicher für erzeugte Ansagen (ElevenLabs kostet je Zeichen). Lebt in der
 * Datenbank (speech-store.ts); hier nur die Schnittstelle, damit die Sprachausgabe ohne
 * Datenbank testbar bleibt.
 */
export type SpeechStore = {
	get(hash: string): Promise<Speech | null>;
	put(hash: string, entry: { voice: string; text: string }, speech: Speech): Promise<void>;
};

export type TtsConfig =
	| { provider: 'server' }
	| {
			provider: 'elevenlabs';
			key: string;
			voice: string;
			/** Erzeugte Ansagen speichern und wiederverwenden */
			store?: SpeechStore;
			/** Satz für Satz speichern: wiederkehrende Sätze kosten dann nichts mehr */
			sentences?: boolean;
	  };

export type Speech = { audio: ArrayBuffer; type: string };

export class TtsError extends Error {}

export const MAX_SPEECH_TEXT = SPEECH_CHUNK;
const TIMEOUT_MS = 20_000;
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

/** Ist der Whisper-Dienst eingetragen? Dann gibt es auch die Server-Stimme. */
export function serverVoiceConfigured(): boolean {
	return !!VOICE_STT_URL;
}

/** Piper-Modelle haben genau eine Stimme; ihr Name steckt im Modellnamen. */
export function piperVoice(model: string): string {
	const name = model.split('/').pop() ?? '';
	return /^piper-[a-z]{2,3}_[A-Z]{2}-(.+)-(?:x_low|low|medium|high)$/.exec(name)?.[1] ?? 'default';
}

async function audioFrom(res: Response, source: string): Promise<Speech> {
	if (!res.ok) {
		const body = (await res.text().catch(() => '')).slice(0, 200);
		throw new TtsError(`${source} antwortet mit ${res.status}: ${body}`);
	}
	const type = res.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
	if (!type.startsWith('audio/')) throw new TtsError(`${source} liefert kein Audio (${type}).`);
	const audio = await res.arrayBuffer();
	if (audio.byteLength === 0 || audio.byteLength > MAX_AUDIO_BYTES) {
		throw new TtsError(`${source} liefert eine unbrauchbare Audiodatei.`);
	}
	return { audio, type };
}

async function fromServer(text: string, speed = 1): Promise<Speech> {
	if (!VOICE_STT_URL) throw new TtsError('Kein Whisper-Dienst eingerichtet (VOICE_STT_URL).');
	const request = () =>
		fetch(`${VOICE_STT_URL}/v1/audio/speech`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				model: VOICE_TTS_MODEL,
				voice: piperVoice(VOICE_TTS_MODEL),
				input: text,
				response_format: 'mp3',
				speed
			}),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
	try {
		let res = await request();
		if (res.status === 404) {
			const body = await res.text();
			if (!isMissingModel(res.status, body)) {
				throw new TtsError(`Server-Stimme antwortet mit 404: ${body.slice(0, 200)}`);
			}
			// Erstes Mal: Stimme herunterladen (~60 MB), dann noch einmal
			await ensureModel(VOICE_TTS_MODEL);
			res = await request();
		}
		return await audioFrom(res, 'Server-Stimme');
	} catch (e) {
		if (e instanceof TtsError) throw e;
		throw new TtsError(
			`Server-Stimme nicht erreichbar: ${e instanceof Error ? e.message : String(e)}`
		);
	}
}

async function fromElevenLabs(
	key: string,
	voice: string,
	text: string,
	speed = 1
): Promise<Speech> {
	try {
		return await elevenSpeech(key, voice, text, speed);
	} catch (e) {
		if (e instanceof ElevenLabsError) throw new TtsError(e.message);
		throw e;
	}
}

/** Schlüssel einer gespeicherten Ansage: ohne API-Schlüssel, damit ein neuer Schlüssel sie behält */
export function speechHash(voice: string, text: string, speed: number): string {
	return createHash('sha256')
		.update(`elevenlabs|${ELEVEN_TTS_MODEL}|${voice}|${speed}|${text}`)
		.digest('base64url');
}

/** Ein Stück mit ElevenLabs – aus dem Speicher, wenn es dort schon liegt */
async function elevenStored(
	config: Extract<TtsConfig, { provider: 'elevenlabs' }>,
	text: string,
	speed: number
): Promise<Speech> {
	const { store } = config;
	const hash = speechHash(config.voice, text, speed);
	const saved = await store?.get(hash).catch((e: unknown) => {
		console.warn('Sprachausgabe: Speicher nicht lesbar', e);
		return null;
	});
	if (saved) return saved;
	const speech = await fromElevenLabs(config.key, config.voice, text, speed);
	await store?.put(hash, { voice: config.voice, text }, speech).catch((e: unknown) => {
		console.warn('Sprachausgabe: nicht gespeichert', e);
	});
	return speech;
}

/** Höchstens so viele Sätze gleichzeitig bei ElevenLabs erzeugen */
const PARALLEL = 3;

async function fromElevenLabsStored(
	config: Extract<TtsConfig, { provider: 'elevenlabs' }>,
	text: string,
	speed: number
): Promise<Speech> {
	const parts = config.store && config.sentences ? speechSentences(text) : [text];
	if (parts.length <= 1) return elevenStored(config, text, speed);
	const done: Speech[] = new Array<Speech>(parts.length);
	let next = 0;
	await Promise.all(
		Array.from({ length: Math.min(PARALLEL, parts.length) }, async () => {
			while (next < parts.length) {
				const i = next++;
				done[i] = await elevenStored(config, parts[i], speed);
			}
		})
	);
	// Nur MP3 lässt sich einfach aneinanderhängen; sonst den ganzen Text am Stück
	if (done.some((d) => d.type !== 'audio/mpeg')) return elevenStored(config, text, speed);
	const joined = joinMp3(done.map((d) => new Uint8Array(d.audio)));
	return {
		audio: joined.buffer.slice(
			joined.byteOffset,
			joined.byteOffset + joined.byteLength
		) as ArrayBuffer,
		type: 'audio/mpeg'
	};
}

/** Zuletzt erzeugte Ansagen: „Ich habe nichts gehört.“ & Co. kosten so nur einmal. */
const cache = new Map<string, Speech>();
const CACHE_ENTRIES = 60;

function cacheKey(config: TtsConfig, text: string, speed: number) {
	return config.provider === 'elevenlabs'
		? `elevenlabs|${config.voice}|${createHash('sha256').update(config.key).digest('base64url')}|${speed}|${text}`
		: `server|${VOICE_TTS_MODEL}|${speed}|${text}`;
}

/**
 * Text → Audio. Wirft TtsError, wenn der Dienst fehlt oder ausfällt. `speed` < 1 spricht langsamer
 * (Barrierefreiheitsprofil, P14).
 */
export async function synthesize(config: TtsConfig, text: string, speed = 1): Promise<Speech> {
	const input = text.replace(/\s+/g, ' ').trim().slice(0, MAX_SPEECH_TEXT);
	if (!input) throw new TtsError('Kein Text zum Vorlesen.');
	// Mit dauerhaftem Speicher ist der die Quelle (und zählt, wie oft eine Ansage wiederkommt)
	if (config.provider === 'elevenlabs' && config.store) {
		return fromElevenLabsStored(config, input, speed);
	}
	const key = cacheKey(config, input, speed);
	const hit = cache.get(key);
	if (hit) {
		cache.delete(key);
		cache.set(key, hit);
		return hit;
	}
	const speech =
		config.provider === 'elevenlabs'
			? await fromElevenLabsStored(config, input, speed)
			: await fromServer(input, speed);
	cache.set(key, speech);
	if (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value as string);
	return speech;
}

/** Nur für Tests */
export function clearSpeechCache() {
	cache.clear();
}
