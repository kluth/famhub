// Ersatz für die Anthropic-API in E2E-Tests. Die nächste Antwort legt der Test fest
// (POST /mock/anthropic); mitgeschnitten wird, was die App gefragt hat.

export const ANTHROPIC_KEY = 'sk-ant-test-famhub-0123456789abcdef';

/** @type {Record<string, unknown>[]} */
const queue = [];
/** @type {{ model: string, effort: unknown, format: unknown, fallbacks: unknown, beta: string, prompt: string }[]} */
const asked = [];

/**
 * @typedef {{ model?: string, fallbacks?: unknown, messages?: { content?: unknown }[],
 *   output_config?: { effort?: unknown, format?: { type?: unknown } } } & Record<string, unknown>} Body
 */

/** @param {import('node:http').IncomingMessage} req @returns {Promise<Body>} */
async function readJson(req) {
	const chunks = [];
	for await (const chunk of req) chunks.push(chunk);
	const parsed = /** @type {unknown} */ (
		JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
	);
	return /** @type {Body} */ (parsed);
}

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown) => void} send
 */
export async function handleAnthropic(url, req, send) {
	if (url.pathname === '/mock/anthropic' && req.method === 'POST') {
		queue.push(await readJson(req));
		send(204);
		return true;
	}
	if (url.pathname === '/mock/anthropic' && req.method === 'GET') {
		send(200, { asked, queued: queue.length });
		return true;
	}
	if (url.pathname === '/mock/anthropic' && req.method === 'DELETE') {
		queue.length = 0;
		asked.length = 0;
		send(204);
		return true;
	}
	if (!url.pathname.startsWith('/anthropic/v1/')) return false;
	const path = url.pathname.slice('/anthropic/v1'.length);
	// Neuere SDKs schicken den Schlüssel als Bearer-Token, ältere als x-api-key
	const key = req.headers['x-api-key'] ?? req.headers.authorization?.replace(/^Bearer /, '');
	if (key !== ANTHROPIC_KEY) {
		send(401, {
			type: 'error',
			error: { type: 'authentication_error', message: 'invalid x-api-key' }
		});
		return true;
	}
	const model = path.match(/^\/models\/([\w.-]+)$/)?.[1];
	if (model && req.method === 'GET') {
		if (!model.startsWith('claude-')) {
			send(404, { type: 'error', error: { type: 'not_found_error', message: 'model' } });
		} else {
			send(200, {
				type: 'model',
				id: model,
				display_name: model,
				created_at: '2026-01-01T00:00:00Z'
			});
		}
		return true;
	}
	if (path === '/messages' && req.method === 'POST') {
		const body = await readJson(req);
		const content = body.messages?.[0]?.content;
		asked.push({
			model: body.model ?? '',
			effort: body.output_config?.effort,
			format: body.output_config?.format?.type,
			fallbacks: body.fallbacks,
			beta: String(req.headers['anthropic-beta'] ?? ''),
			// Bilder und PDFs nur als Kennung mitschneiden, nicht die Base64-Daten
			prompt:
				typeof content === 'string'
					? content
					: JSON.stringify(
							Array.isArray(content)
								? content.map(
										(/** @type {{ type?: string, source?: { media_type?: string } }} */ b) =>
											b.type === 'text' ? b : { type: b.type, media: b.source?.media_type }
									)
								: content
						)
		});
		const next = queue.shift();
		if (next && next.status) {
			send(Number(next.status), { type: 'error', error: { type: 'api_error', message: 'mock' } });
			return true;
		}
		send(200, {
			id: 'msg_mock',
			type: 'message',
			role: 'assistant',
			model: body.model,
			// `{ text }` = freier Text (z. B. Begrüßung), sonst JSON wie bei strukturierter Ausgabe
			content: [
				{
					type: 'text',
					text:
						typeof next?.text === 'string'
							? next.text
							: JSON.stringify(next ?? { intent: 'unknown' })
				}
			],
			stop_reason: next?.stop_reason ?? 'end_turn',
			stop_sequence: null,
			usage: { input_tokens: 10, output_tokens: 10 }
		});
		return true;
	}
	return false;
}
