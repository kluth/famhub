import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { speakWith, speechChain } from '#lib/server/voice/speech.js';
import { familySpeechStore } from '#lib/server/voice/speech-store.js';
import { TtsError } from '#lib/server/voice/tts.js';
import { VOICE_SAMPLE } from '#lib/voice/phrases.js';

const limiter = new RateLimiter(10, 5 * 60 * 1000);

/** Hörprobe der eingestellten Stimme (Einstellungen). 204 = das Tablet spricht selbst. */
export const POST: RequestHandler = async (event) => {
	const { family, user } = requireParent(event);
	if (!limiter.consume(user.id)) error(429, 'Zu viele Hörproben. Bitte kurz warten.');
	const chain = await speechChain(family, familySpeechStore(family.id));
	if (chain.length === 0) return new Response(null, { status: 204 });
	try {
		const speech = await speakWith(chain, VOICE_SAMPLE);
		return new Response(speech.audio, {
			headers: {
				'content-type': speech.type,
				'cache-control': 'no-store',
				'x-famhub-voice': speech.provider
			}
		});
	} catch (e) {
		if (!(e instanceof TtsError)) throw e;
		error(502, e.message);
	}
};
