import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { maySpeak, speakWith, speechChain } from '#lib/server/voice/speech.js';
import { familySpeechStore } from '#lib/server/voice/speech-store.js';
import { MAX_SPEECH_TEXT, TtsError } from '#lib/server/voice/tts.js';
import { SLOW_SPEECH } from '#lib/a11y.js';

/** Max. 60 Ansagen je Tablet in 5 Minuten */
const limiter = new RateLimiter(60, 5 * 60 * 1000);

/**
 * Antwort des Sprachassistenten als Audio. Nur feste Ansagen und die letzten Antworten des
 * Servers an genau dieses Tablet. 204 = das Tablet soll selbst sprechen.
 */
export const POST: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	if (!family.voiceEnabled) error(403, 'Die Sprachsteuerung ist ausgeschaltet.');
	const body = (await event.request.json().catch(() => ({}))) as { text?: unknown; slow?: unknown };
	const text = typeof body.text === 'string' ? body.text : '';
	if (!text || text.length > MAX_SPEECH_TEXT) error(400, 'Text fehlt oder ist zu lang');
	if (!maySpeak(device.id, text)) error(403, 'Diesen Text liest das Tablet nicht vor.');
	if (!limiter.consume(device.id)) error(429, 'Zu viele Ansagen');

	const chain = await speechChain(family, familySpeechStore(family.id));
	if (chain.length === 0) return new Response(null, { status: 204 });
	try {
		// Barrierefreiheitsprofil (P14): langsamer sprechen
		const speech = await speakWith(chain, text, body.slow === true ? SLOW_SPEECH : 1);
		return new Response(speech.audio, {
			headers: { 'content-type': speech.type, 'cache-control': 'no-store' }
		});
	} catch (e) {
		if (!(e instanceof TtsError)) throw e;
		error(502, 'Die Sprachausgabe ist gerade nicht erreichbar.');
	}
};
