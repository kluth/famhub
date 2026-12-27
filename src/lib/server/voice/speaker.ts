import { existsSync } from 'node:fs';
import { error, json, type RequestEvent } from '@sveltejs/kit';
import { resolve } from 'node:path';
import { SPEAKER_MODEL } from '$app/env/private';
import { levelOf, recognize } from '#lib/server/biometrics.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import type { Family } from '#lib/server/db/schema.js';
import { SpeakerError, embedWav as embedWithModel } from './speaker-model.js';

/** Stimmerkennung im Server: Modell aus SPEAKER_MODEL, Endpunkte und Sprecher-Erkennung. */

const modelPath = () => resolve(SPEAKER_MODEL);

/** Liegt das Modell bereit? (im Docker-Image immer, lokal nach scripts/fetch-speaker-model.sh) */
export function speakerModelReady(): boolean {
	return existsSync(modelPath());
}

const embedWav = (bytes: Uint8Array) => embedWithModel(bytes, modelPath());

/** Ein Familien-Haushalt spricht nicht öfter als das: 120 Aufnahmen je Gerät/Person in 15 Min. */
const embedLimiter = new RateLimiter(120, 15 * 60 * 1000);
/** ~10 s Sprache (16 kHz, 16 bit) */
const MAX_AUDIO_BYTES = 400 * 1024;

/**
 * Antwort für die Aufnahme-Endpunkte (Tablet und App): multipart mit `audio` (WAV).
 * Gibt das Stimm-Merkmal zurück; erkannt bzw. gespeichert wird es danach.
 */
export async function embedResponse(
	event: RequestEvent,
	family: Family,
	who: string
): Promise<Response> {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.startsWith('multipart/form-data')) error(415, 'Aufnahme erwartet');
	if (levelOf(family, 'voice') === 'off') {
		return json({ ok: false, error: 'Die Stimmerkennung ist ausgeschaltet.' }, { status: 403 });
	}
	if (!speakerModelReady()) {
		return json({ ok: false, error: 'Auf dem Server fehlt das Sprecher-Modell.' }, { status: 503 });
	}
	if (!embedLimiter.consume(who)) {
		return json(
			{ ok: false, error: 'Zu viele Versuche. Bitte später erneut versuchen.' },
			{ status: 429 }
		);
	}
	const form = await event.request.formData();
	const audio = form.get('audio');
	if (!(audio instanceof Blob) || audio.size === 0) error(400, 'Aufnahme fehlt');
	if (audio.size > MAX_AUDIO_BYTES) error(413, 'Aufnahme zu lang');
	try {
		const vector = await embedWav(new Uint8Array(await audio.arrayBuffer()));
		return json({ ok: true, vector });
	} catch (e) {
		if (e instanceof SpeakerError) return json({ ok: false, error: e.message }, { status: 400 });
		throw e;
	}
}

/**
 * Wer spricht? Für Sprachbefehle: aus derselben Aufnahme wie die Spracherkennung.
 * Liefert nur eine sichere Zuordnung, sonst null – Fehler werden verschluckt.
 */
export async function identifySpeaker(family: Family, audio: Blob): Promise<string | null> {
	if (levelOf(family, 'voice') === 'off' || !speakerModelReady()) return null;
	try {
		const vector = await embedWav(new Uint8Array(await audio.arrayBuffer()));
		const result = await recognize(family, 'voice', [vector], undefined, 'speech');
		return result.ok ? result.memberId : null;
	} catch (e) {
		if (!(e instanceof SpeakerError)) console.warn('Stimmerkennung:', e);
		return null;
	}
}
