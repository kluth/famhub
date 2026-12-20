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

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown) => void} send
 * @returns {Promise<boolean>}
 */
export async function handleStt(url, req, send) {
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
	if (url.pathname === '/mock/stt' && req.method === 'GET') {
		send(200, received);
		return true;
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
