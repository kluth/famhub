// OpenAI-kompatibler Whisper-Ersatz (wie speaches) für E2E-Tests. Die nächste „Erkennung“
// legt der Test vorher fest; mitgeschnitten wird, was das Tablet hochgeladen hat.

/** @type {string[]} */
const queue = [];

/** @param {import('node:http').IncomingMessage} req */
async function readAll(req) {
	const chunks = [];
	for await (const chunk of req) chunks.push(chunk);
	return Buffer.concat(chunks);
}
/** @type {{ bytes: number, wav: boolean, model: string, language: string, prompt: string }[]} */
const received = [];

/** Vorgelesene Texte: welcher Dienst, welche Stimme
 * @type {{ via: 'server' | 'elevenlabs', text: string, voice: string, model: string }[]} */
const spoken = [];
/** Aufnahmen an ElevenLabs @type {{ bytes: number, model: string, language: string, keyterms: string[] }[]} */
const elevenHeard = [];
export const ELEVEN_KEY = 'sk_test_famhub_1234567890';

/** 0,2 s Stille als WAV (16 kHz mono) – spielt jeder Browser ab */
function silenceWav() {
	const samples = 3200;
	const buf = Buffer.alloc(44 + samples * 2);
	buf.write('RIFF', 0);
	buf.writeUInt32LE(36 + samples * 2, 4);
	buf.write('WAVEfmt ', 8);
	buf.writeUInt32LE(16, 16);
	buf.writeUInt16LE(1, 20);
	buf.writeUInt16LE(1, 22);
	buf.writeUInt32LE(16000, 24);
	buf.writeUInt32LE(32000, 28);
	buf.writeUInt16LE(2, 32);
	buf.writeUInt16LE(16, 34);
	buf.write('data', 36);
	buf.writeUInt32LE(samples * 2, 40);
	return buf;
}

/** @param {FormDataEntryValue | null} value */
const text = (value) => (typeof value === 'string' ? value : '');

/** @param {import('node:http').ServerResponse} res */
function sendAudio(res) {
	res.writeHead(200, { 'content-type': 'audio/wav' });
	res.end(silenceWav());
}

/**
 * Stille als MP3 wie bei ElevenLabs: 20 leere Frames (MPEG1 Layer III, 128 kbit/s, Mono)
 * @param {import('node:http').ServerResponse} res
 */
function sendMp3(res) {
	const frame = Buffer.alloc(417);
	frame.set([0xff, 0xfb, 0x90, 0xc4]);
	res.writeHead(200, { 'content-type': 'audio/mpeg' });
	res.end(Buffer.concat(Array.from({ length: 20 }, () => frame)));
}

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown) => void} send
 * @param {import('node:http').ServerResponse} res
 * @returns {Promise<boolean>}
 */
export async function handleStt(url, req, send, res) {
	if (url.pathname === '/health') {
		send(200, { status: 'ok' });
		return true;
	}
	if (url.pathname === '/mock/stt' && req.method === 'POST') {
		const parsed = /** @type {unknown} */ (JSON.parse((await readAll(req)).toString()));
		const body = /** @type {{ text: string }} */ (parsed);
		queue.push(body.text);
		send(200, { queued: queue.length });
		return true;
	}
	// Übrig gebliebene „Erkennungen“ früherer Tests verwerfen
	if (url.pathname === '/mock/stt' && req.method === 'DELETE') {
		queue.length = 0;
		send(200, { queued: 0 });
		return true;
	}
	if (url.pathname === '/mock/stt' && req.method === 'GET') {
		send(200, received);
		return true;
	}
	if (url.pathname === '/mock/tts' && req.method === 'GET') {
		send(200, { spoken, elevenHeard });
		return true;
	}
	// speaches: Piper-Stimme
	if (url.pathname === '/v1/audio/speech' && req.method === 'POST') {
		const parsed = /** @type {unknown} */ (JSON.parse((await readAll(req)).toString()));
		const body = /** @type {{ input: string, voice: string, model: string }} */ (parsed);
		spoken.push({ via: 'server', text: body.input, voice: body.voice, model: body.model });
		sendAudio(res);
		return true;
	}
	// ElevenLabs
	if (url.pathname.startsWith('/eleven/')) {
		if (req.headers['xi-api-key'] !== ELEVEN_KEY) {
			send(401, { detail: { status: 'invalid_api_key' } });
			return true;
		}
		const path = url.pathname.slice('/eleven'.length);
		if (path === '/v2/voices' && req.method === 'GET') {
			send(200, {
				voices: [
					{ voice_id: 'voiceAnna01', name: 'Anna' },
					{ voice_id: 'voiceBen02', name: 'Ben' }
				],
				has_more: false
			});
			return true;
		}
		const tts = /^\/v1\/text-to-speech\/([\w-]+)$/.exec(path);
		if (tts && req.method === 'POST') {
			const parsed = /** @type {unknown} */ (JSON.parse((await readAll(req)).toString()));
			const body = /** @type {{ text: string, model_id: string }} */ (parsed);
			spoken.push({
				via: 'elevenlabs',
				text: body.text,
				voice: tts[1] ?? '',
				model: body.model_id
			});
			sendMp3(res);
			return true;
		}
		if (path === '/v1/speech-to-text' && req.method === 'POST') {
			const form = await new Response(await readAll(req), {
				headers: { 'content-type': req.headers['content-type'] ?? '' }
			}).formData();
			const file = form.get('file');
			elevenHeard.push({
				bytes: file instanceof Blob ? file.size : 0,
				model: text(form.get('model_id')),
				language: text(form.get('language_code')),
				keyterms: form.getAll('keyterms').map(text)
			});
			send(200, { text: queue.shift() ?? '', language_code: 'deu' });
			return true;
		}
	}
	if (url.pathname === '/v1/audio/transcriptions' && req.method === 'POST') {
		const form = await new Response(await readAll(req), {
			headers: { 'content-type': req.headers['content-type'] ?? '' }
		}).formData();
		/** @param {string} key */
		const field = (key) => {
			const value = form.get(key);
			return typeof value === 'string' ? value : '';
		};
		const file = form.get('file');
		const bytes =
			file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
		received.push({
			bytes: bytes.length,
			wav: new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF',
			model: field('model'),
			language: field('language'),
			prompt: field('prompt')
		});
		send(200, { text: queue.shift() ?? '' });
		return true;
	}
	return false;
}
