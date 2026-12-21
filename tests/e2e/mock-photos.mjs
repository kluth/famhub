// Ersatz für die Google-Photos-Picker-API in E2E-Tests.
import { readFileSync } from 'node:fs';

const FILES = {
	strand: readFileSync(new URL('./fixtures/foto-strand.jpg', import.meta.url)),
	wald: readFileSync(new URL('./fixtures/foto-wald.jpg', import.meta.url))
};

/** @type {Map<string, { mediaItemsSet: boolean }>} */
const sessions = new Map();
let counter = 0;

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown, headers?: Record<string, string>) => void} send
 * @param {import('node:http').ServerResponse} res
 */
export function handlePhotos(url, req, send, res) {
	const path = url.pathname;
	const authorized = /^Bearer at-/.test(req.headers.authorization ?? '');
	const base = `${url.protocol}//${url.host}`;

	if (path.startsWith('/photospicker/v1/')) {
		if (!authorized) return (send(401, { error: { message: 'unauthenticated' } }), true);
		if (path === '/photospicker/v1/sessions' && req.method === 'POST') {
			const id = `ps-${++counter}`;
			sessions.set(id, { mediaItemsSet: false });
			send(200, {
				id,
				pickerUri: `${base}/mock/photos/pick/${id}`,
				pollingConfig: { pollInterval: '0.5s', timeoutIn: '120s' },
				mediaItemsSet: false
			});
			return true;
		}
		const m = path.match(/^\/photospicker\/v1\/sessions\/([^/]+)$/);
		if (m) {
			const session = sessions.get(m[1]);
			if (!session) return (send(404, { error: { message: 'not found' } }), true);
			if (req.method === 'DELETE') return (sessions.delete(m[1]), send(200, {}), true);
			send(200, { id: m[1], pickerUri: `${base}/mock/photos/pick/${m[1]}`, ...session });
			return true;
		}
		if (path === '/photospicker/v1/mediaItems') {
			const session = sessions.get(url.searchParams.get('sessionId') ?? '');
			if (!session?.mediaItemsSet) return (send(400, { error: { message: 'not set' } }), true);
			/** @param {string} id @param {string} type @param {number} w @param {number} h */
			const item = (id, type, w, h) => ({
				id,
				type,
				createTime: '2026-08-01T10:00:00Z',
				mediaFile: {
					baseUrl: `${base}/mock/photos/media/${id}`,
					mimeType: type === 'VIDEO' ? 'video/mp4' : 'image/jpeg',
					mediaFileMetadata: { width: w, height: h }
				}
			});
			send(200, {
				mediaItems: [
					item('strand', 'PHOTO', 4000, 3000),
					item('wald', 'PHOTO', 3000, 4000),
					item('video', 'VIDEO', 1920, 1080)
				]
			});
			return true;
		}
		return (send(404, {}), true);
	}

	// Auswahl in „Google Fotos“: Aufruf der pickerUri gilt als fertig ausgewählt
	const pick = path.match(/^\/mock\/photos\/pick\/([^/]+)/);
	if (pick) {
		const session = sessions.get(pick[1]);
		if (session) session.mediaItemsSet = true;
		res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
		res.end('<!doctype html><title>Google Fotos</title><p>Auswahl fertig</p>');
		return true;
	}
	const media = path.match(/^\/mock\/photos\/media\/([a-z]+)=/);
	if (media) {
		if (!authorized) return (send(401, {}), true);
		const file = FILES[/** @type {'strand'|'wald'} */ (media[1])];
		if (!file) return (send(404, {}), true);
		res.writeHead(200, { 'content-type': 'image/jpeg' });
		res.end(file);
		return true;
	}
	return false;
}
