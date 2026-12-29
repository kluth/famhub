/**
 * ElevenLabs: Spracherkennung (Scribe), Sprachausgabe und Stimmenliste.
 * Der API-Schlüssel gehört der Familie und kommt aus der Datenbank.
 */
import { ELEVENLABS_API_URL } from '$app/env/private';

export class ElevenLabsError extends Error {}

/** Schnell und mehrsprachig; Deutsch erzwingen wir über language_code */
export const ELEVEN_TTS_MODEL = 'eleven_flash_v2_5';
export const ELEVEN_STT_MODEL = 'scribe_v3';
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

export type ElevenVoice = { id: string; name: string };

function unreachable(e: unknown): never {
	throw new ElevenLabsError(
		`ElevenLabs nicht erreichbar: ${e instanceof Error ? e.message : String(e)}`
	);
}

async function failure(res: Response): Promise<ElevenLabsError> {
	if (res.status === 401 || res.status === 403) {
		return new ElevenLabsError(
			'ElevenLabs lehnt den API-Schlüssel ab. Ist er vollständig und hat er die nötigen Rechte?'
		);
	}
	if (res.status === 402 || res.status === 429) {
		return new ElevenLabsError('Das ElevenLabs-Kontingent ist aufgebraucht oder ausgelastet.');
	}
	const body = (await res.text().catch(() => '')).slice(0, 200);
	return new ElevenLabsError(`ElevenLabs antwortet mit ${res.status}: ${body}`);
}

/** Stimmen des Kontos (eigene und gespeicherte). Prüft dabei auch den Schlüssel. */
export async function elevenVoices(key: string): Promise<ElevenVoice[]> {
	let res: Response;
	try {
		res = await fetch(`${ELEVENLABS_API_URL}/v2/voices?page_size=100`, {
			headers: { 'xi-api-key': key, accept: 'application/json' },
			signal: AbortSignal.timeout(10_000)
		});
	} catch (e) {
		unreachable(e);
	}
	if (!res.ok) throw await failure(res);
	const data = (await res.json().catch(() => ({}))) as { voices?: unknown };
	if (!Array.isArray(data.voices)) return [];
	return data.voices
		.map((v: unknown) => {
			const voice = (v ?? {}) as { voice_id?: unknown; name?: unknown };
			if (typeof voice.voice_id !== 'string' || !/^[\w-]{1,64}$/.test(voice.voice_id)) return null;
			const name = typeof voice.name === 'string' && voice.name ? voice.name : voice.voice_id;
			return { id: voice.voice_id, name: name.slice(0, 80) };
		})
		.filter((v): v is ElevenVoice => v !== null);
}

/** Text → MP3 */
export async function elevenSpeech(
	key: string,
	voice: string,
	text: string,
	speed = 1
): Promise<{ audio: ArrayBuffer; type: string }> {
	let res: Response;
	try {
		res = await fetch(
			`${ELEVENLABS_API_URL}/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`,
			{
				method: 'POST',
				headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
				body: JSON.stringify({
					text,
					model_id: ELEVEN_TTS_MODEL,
					language_code: 'de',
					// Langsamer sprechen (Barrierefreiheitsprofil); ElevenLabs erlaubt 0,7–1,2
					...(speed !== 1 ? { voice_settings: { speed: Math.max(0.7, Math.min(1.2, speed)) } } : {})
				}),
				signal: AbortSignal.timeout(20_000)
			}
		);
	} catch (e) {
		unreachable(e);
	}
	if (!res.ok) throw await failure(res);
	const type = res.headers.get('content-type')?.split(';')[0]?.trim() || 'audio/mpeg';
	if (!type.startsWith('audio/'))
		throw new ElevenLabsError(`ElevenLabs liefert kein Audio (${type}).`);
	const audio = await res.arrayBuffer();
	if (audio.byteLength === 0 || audio.byteLength > MAX_AUDIO_BYTES) {
		throw new ElevenLabsError('ElevenLabs liefert eine unbrauchbare Audiodatei.');
	}
	return { audio, type };
}

/**
 * Fachbegriffe für die Erkennung (Namen, Aufgaben): höchstens 5 Wörter und 50 Zeichen je
 * Begriff, ohne Klammern. Wenige reichen – jeder Aufruf mit Begriffen kostet etwas mehr.
 */
export function keyterms(terms: string[], max = 40): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const raw of terms) {
		const term = raw
			.replace(/[<>{}[\]\\]/g, ' ')
			.replace(/\p{Extended_Pictographic}/gu, ' ')
			.replace(/\s+/g, ' ')
			.trim();
		if (!term || term.length > 50 || term.split(' ').length > 5) continue;
		const k = term.toLowerCase();
		if (seen.has(k)) continue;
		seen.add(k);
		out.push(term);
		if (out.length >= max) break;
	}
	return out;
}

/** WAV → Text (Deutsch) */
export async function elevenTranscribe(key: string, audio: Blob, terms: string[] = []) {
	const request = (withTerms: boolean) => {
		const form = new FormData();
		form.set('model_id', ELEVEN_STT_MODEL);
		form.set('file', audio, 'sprache.wav');
		form.set('language_code', 'de');
		form.set('tag_audio_events', 'false');
		if (withTerms) for (const term of terms) form.append('keyterms', term);
		return fetch(`${ELEVENLABS_API_URL}/v1/speech-to-text`, {
			method: 'POST',
			headers: { 'xi-api-key': key, accept: 'application/json' },
			body: form,
			signal: AbortSignal.timeout(30_000)
		});
	};
	let res: Response;
	try {
		res = await request(terms.length > 0);
		// Begriffe abgelehnt (z. B. Sonderzeichen in einem Namen)? Dann ohne
		if ((res.status === 400 || res.status === 422) && terms.length > 0) res = await request(false);
	} catch (e) {
		unreachable(e);
	}
	if (!res.ok) throw await failure(res);
	const data = (await res.json().catch(() => ({}))) as { text?: unknown };
	return typeof data.text === 'string' ? data.text : '';
}
