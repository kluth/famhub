// Nachbildung eines Web-Push-Dienstes (wie FCM): nimmt verschlüsselte Nachrichten an
// und legt sie zum Abholen durch die Tests ab. Endpunkte mit „gone“ im Namen antworten 410.

/** @type {{ id: string, headers: Record<string, string>, body: string }[]} */
const received = [];

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown) => void} send
 * @returns {Promise<boolean>} true, wenn die Anfrage hier beantwortet wurde
 */
export async function handlePush(url, req, send) {
	if (!url.pathname.startsWith('/mock/push')) return false;
	if (url.pathname === '/mock/push') {
		if (req.method === 'DELETE') received.length = 0;
		send(200, received);
		return true;
	}
	const id = decodeURIComponent(url.pathname.slice('/mock/push/'.length));
	if (req.method !== 'POST') {
		send(405, { error: 'POST erwartet' });
		return true;
	}
	/** @type {Buffer[]} */
	const chunks = [];
	for await (const chunk of /** @type {AsyncIterable<Buffer>} */ (req)) chunks.push(chunk);
	if (id.includes('gone')) {
		send(410, { error: 'Abo abgelaufen' });
		return true;
	}
	const pick = ['authorization', 'ttl', 'urgency', 'topic', 'content-encoding', 'content-type'];
	received.push({
		id,
		headers: Object.fromEntries(pick.map((h) => [h, String(req.headers[h] ?? '')])),
		body: Buffer.concat(chunks).toString('base64')
	});
	send(201);
	return true;
}
