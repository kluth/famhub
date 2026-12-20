/**
 * Spracherkennung über einen OpenAI-kompatiblen Whisper-Dienst (z. B. speaches im Docker-Stack).
 * Die Adresse kommt aus der Server-Konfiguration, nicht von Nutzern.
 */
import { VOICE_STT_MODEL, VOICE_STT_URL } from '$app/env/private';

const TIMEOUT_MS = 30_000;

export class SttError extends Error {}

export function sttConfigured(): boolean {
	return !!VOICE_STT_URL;
}

let modelReady: Promise<void> | null = null;

/** speaches lädt Modelle erst auf Anfrage herunter (POST /v1/models/<id>). */
async function ensureModel(): Promise<void> {
	modelReady ??= fetch(`${VOICE_STT_URL}/v1/models/${VOICE_STT_MODEL}`, {
		method: 'POST',
		signal: AbortSignal.timeout(15 * 60_000)
	})
		.then((res) => {
			if (!res.ok && res.status !== 409) {
				throw new SttError(`Modell ${VOICE_STT_MODEL} nicht ladbar (${res.status})`);
			}
		})
		.catch((e: unknown) => {
			modelReady = null;
			throw e;
		});
	return modelReady;
}

async function request(audio: Blob, prompt: string) {
	const form = new FormData();
	form.set('file', audio, 'sprache.wav');
	form.set('model', VOICE_STT_MODEL);
	form.set('language', 'de');
	form.set('response_format', 'json');
	form.set('temperature', '0');
	// Namen und Aufgaben als Hinweis: Whisper schreibt sie dann richtig
	if (prompt) form.set('prompt', prompt.slice(0, 800));
	return fetch(`${VOICE_STT_URL}/v1/audio/transcriptions`, {
		method: 'POST',
		body: form,
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
}

/** Text aus einer WAV-Aufnahme. Wirft SttError, wenn der Dienst fehlt oder ausfällt. */
export async function transcribe(audio: Blob, prompt = ''): Promise<string> {
	if (!VOICE_STT_URL) throw new SttError('Kein Whisper-Dienst eingerichtet (VOICE_STT_URL).');
	let res: Response;
	try {
		res = await request(audio, prompt);
		if (res.status === 404) {
			const body = await res.text();
			if (/not installed|download/i.test(body)) {
				await ensureModel();
				res = await request(audio, prompt);
			} else throw new SttError(`Whisper antwortet mit 404: ${body.slice(0, 200)}`);
		}
	} catch (e) {
		if (e instanceof SttError) throw e;
		throw new SttError(`Whisper nicht erreichbar: ${e instanceof Error ? e.message : String(e)}`);
	}
	if (!res.ok)
		throw new SttError(`Whisper-Fehler ${res.status}: ${(await res.text()).slice(0, 200)}`);
	const data = (await res.json().catch(() => ({}))) as { text?: unknown };
	return typeof data.text === 'string' ? cleanTranscript(data.text) : '';
}

/** Whisper erfindet bei Stille gern Abspanntexte – die verwerfen wir. */
export function cleanTranscript(text: string): string {
	const t = text.replace(/\s+/g, ' ').trim();
	if (/untertitel|amara\.org|vielen dank fürs zuschauen|copyright|swr \d+|zdf/i.test(t)) return '';
	return t;
}

/** Ist der Dienst erreichbar? Für die Einstellungsseite. */
export async function sttStatus(): Promise<'off' | 'ok' | 'unreachable'> {
	if (!VOICE_STT_URL) return 'off';
	try {
		const res = await fetch(`${VOICE_STT_URL}/health`, { signal: AbortSignal.timeout(3000) });
		return res.ok ? 'ok' : 'unreachable';
	} catch {
		return 'unreachable';
	}
}
