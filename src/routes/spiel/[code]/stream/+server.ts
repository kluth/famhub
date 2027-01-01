import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { onShutdown } from '#lib/server/events.js';
import { roomByCode, roomView, subscribeRoom } from '#lib/server/spieleabend.js';
import { viewerOf } from '#lib/server/spieleabend-http.js';
import { rememberSpoken } from '#lib/server/voice/speech.js';

const KEEPALIVE_MS = 25_000;

/**
 * Live-Stand eines Spieleabends (Server-Sent Events): bei jeder Änderung der ganze Stand so,
 * wie ihn dieser Zuschauer sehen darf. `?once=1` liefert ihn einmal als JSON (Notlösung).
 */
export const GET: RequestHandler = (event) => {
	const room = roomByCode(event.params.code);
	if (!room) error(404, 'Diesen Spieleabend gibt es nicht (mehr).');
	const viewer = viewerOf(event, room);
	if (!viewer.host && !viewer.player) error(403, 'Bitte zuerst beitreten.');
	const playerId = viewer.player?.id ?? null;
	const current = () => {
		const r = roomByCode(room.code);
		if (!r) return null;
		const player = playerId ? (r.players.find((p) => p.id === playerId) ?? null) : null;
		if (playerId && !player) return null;
		const view = roomView(r, { host: viewer.host, player });
		// Der Moderator spricht mit der Stimme des Tablets – dafür muss der Server den Satz kennen
		if (view.say && event.locals.device) rememberSpoken(event.locals.device.id, view.say.text);
		return view;
	};
	if (event.url.searchParams.has('once')) {
		const view = current();
		return new Response(JSON.stringify(view ?? { gone: true }), {
			headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
		});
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
					// schon zu
				}
			};
			const push = () => {
				const view = current();
				if (!view) {
					// Raum beendet oder hinausgeworfen
					send(`event: gone\ndata: {}\n\n`);
					close();
					return;
				}
				send(`event: state\ndata: ${JSON.stringify(view)}\n\n`);
			};
			const unsubscribe = subscribeRoom(room.code, push);
			const keepalive = setInterval(() => send(`: ping\n\n`), KEEPALIVE_MS);
			const offShutdown = onShutdown(close);
			cleanup = () => {
				unsubscribe();
				clearInterval(keepalive);
				offShutdown();
			};
			push();
		},
		cancel() {
			cleanup();
		}
	});
	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-store',
			'x-accel-buffering': 'no'
		}
	});
};
