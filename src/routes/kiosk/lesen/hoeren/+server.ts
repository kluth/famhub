import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { listenReading } from '#lib/server/reading.js';
import { SttError } from '#lib/server/voice/stt.js';
import { PAGE_MAX } from '#lib/reading.js';

/** Bis zu zwei Minuten Vorlesen (Opus, 32 kbit/s) */
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

/** „Hör mir zu“: Aufnahme + Seitentext → Lob und Übungswörter. Es wird nichts gespeichert. */
export const POST: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	const form = await event.request.formData();
	const audio = form.get('audio');
	const text = form.get('text');
	if (!(audio instanceof Blob) || audio.size === 0) {
		return json({ error: 'Ich habe nichts gehört.' }, { status: 400 });
	}
	if (audio.size > MAX_AUDIO_BYTES) {
		return json({ error: 'Das war zu lang – lies lieber eine Seite auf einmal.' }, { status: 413 });
	}
	if (typeof text !== 'string' || !text.trim()) {
		return json({ error: 'Fotografiere zuerst die Buchseite.' }, { status: 400 });
	}
	const member = await getKioskMember(device);
	try {
		const result = await listenReading(
			family,
			audio,
			text.slice(0, PAGE_MAX),
			member?.displayName ?? ''
		);
		return json(result);
	} catch (e) {
		if (!(e instanceof SttError)) throw e;
		console.warn('Hör mir zu:', e.message);
		return json(
			{ error: 'Die Spracherkennung ist gerade nicht erreichbar. Bitte später noch einmal.' },
			{ status: 503 }
		);
	}
};
