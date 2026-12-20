import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	validateDeviceToken,
	validateSessionToken,
	resolveActiveFamily,
	DEVICE_COOKIE,
	SESSION_COOKIE
} from '#lib/server/auth.js';
import { onShutdown, subscribe } from '#lib/server/events.js';

const KEEPALIVE_MS = 25_000; // unter dem Idle-Timeout von Cloudflare (100 s)
const REAUTH_MS = 60_000;

/**
 * Server-Sent Events für Live-Updates. Funktioniert für Tablets (Geräte-Token)
 * und Eltern (Sitzung). Die Berechtigung wird regelmäßig neu geprüft; wird ein
 * Tablet entkoppelt oder eine Sitzung beendet, schließt sich der Stream.
 */
export const GET: RequestHandler = ({ locals, cookies, request }) => {
	const familyId = locals.deviceFamily?.id ?? locals.family?.id;
	if (!familyId) error(401, 'Nicht angemeldet');

	const deviceToken = locals.device ? cookies.get(DEVICE_COOKIE) : undefined;
	const sessionToken = !locals.device ? cookies.get(SESSION_COOKIE) : undefined;

	async function stillAuthorized(): Promise<boolean> {
		if (deviceToken) {
			const d = await validateDeviceToken(deviceToken);
			return d?.family.id === familyId;
		}
		if (sessionToken) {
			const s = await validateSessionToken(sessionToken);
			if (!s) return false;
			const active = await resolveActiveFamily(s.session, s.user);
			return active?.family.id === familyId;
		}
		return false;
	}

	const encoder = new TextEncoder();
	let cleanup = () => {};

	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			let closed = false;
			const send = (chunk: string) => {
				if (closed) return;
				try {
					controller.enqueue(encoder.encode(chunk));
				} catch {
					close();
				}
			};
			const close = () => {
				if (closed) return;
				closed = true;
				cleanup();
				try {
					controller.close();
				} catch {
					// bereits geschlossen
				}
			};

			const unsubscribe = subscribe(familyId, (event) => {
				send(`event: change\ndata: ${JSON.stringify(event)}\n\n`);
			});
			const keepalive = setInterval(() => send(`: ping\n\n`), KEEPALIVE_MS);
			const reauth = setInterval(() => {
				stillAuthorized()
					.then((ok) => {
						if (!ok) {
							send(`event: unauthorized\ndata: {}\n\n`);
							close();
						}
					})
					.catch(() => {});
			}, REAUTH_MS);
			const offShutdown = onShutdown(close);

			cleanup = () => {
				unsubscribe();
				clearInterval(keepalive);
				clearInterval(reauth);
				offShutdown();
			};

			request.signal.addEventListener('abort', close);
			// Client-Wiederverbindung nach 3 s
			send(`retry: 3000\nevent: ready\ndata: {}\n\n`);
		},
		cancel() {
			cleanup();
		}
	});

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream; charset=utf-8',
			'cache-control': 'no-cache, no-transform',
			connection: 'keep-alive',
			'x-accel-buffering': 'no'
		}
	});
};
