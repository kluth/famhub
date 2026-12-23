import { json } from '@sveltejs/kit';
import { FormError } from './validation.js';
import { saveVoiceMessage, type VoiceInput } from './together.js';
import { VOICE_MAX_BYTES } from '#lib/together.js';

/** Aufnahme aus dem Formular lesen, prüfen und speichern – Antwort als JSON */
export async function receiveVoice(
	request: Request,
	familyId: string,
	who: Pick<VoiceInput, 'fromMemberId' | 'fromDevice'>
) {
	const length = Number(request.headers.get('content-length') ?? 0);
	if (length > VOICE_MAX_BYTES + 64 * 1024) {
		return json({ error: 'Die Aufnahme ist zu lang.' }, { status: 413 });
	}
	const form = await request.formData().catch(() => null);
	const audio = form?.get('audio');
	if (!form || !(audio instanceof Blob) || audio.size > VOICE_MAX_BYTES) {
		return json({ error: 'Keine Aufnahme erhalten.' }, { status: 400 });
	}
	const to = form.get('to');
	try {
		const id = await saveVoiceMessage(familyId, {
			...who,
			toMemberId: typeof to === 'string' && to ? to : null,
			bytes: new Uint8Array(await audio.arrayBuffer()),
			durationMs: Number(form.get('durationMs'))
		});
		return json({ id });
	} catch (e) {
		if (e instanceof FormError) return json({ error: e.message }, { status: 400 });
		throw e;
	}
}
