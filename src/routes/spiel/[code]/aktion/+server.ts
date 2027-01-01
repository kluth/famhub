import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	advance,
	closeRoom,
	draw,
	kickPlayer,
	leaderOf,
	leaveRoom,
	react,
	roomByCode,
	startGame,
	submitAnswer,
	submitGuess
} from '#lib/server/spieleabend.js';
import { clearPlayerCookie, viewerOf } from '#lib/server/spieleabend-http.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { isGameKind, type Level } from '#lib/spieleabend.js';

const limiter = new RateLimiter(240, 60_000);
/** Malen schickt laufend kleine Stücke */
const inkLimiter = new RateLimiter(1500, 60_000);

/**
 * Spielzüge: `answer`, `guess`, `draw`, `react` (Mitspieler), `start` / `next` (Tablet oder Spielleitung am Handy),
 * `end` und `kick` (nur das Tablet bzw. die Spielleitung), `leave` (man selbst).
 */
export const POST: RequestHandler = async (event) => {
	const room = roomByCode(event.params.code);
	if (!room) error(404, 'Diesen Spieleabend gibt es nicht (mehr).');
	const { host, player } = viewerOf(event, room);
	if (!host && !player) error(403, 'Bitte zuerst beitreten.');
	const body = (await event.request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body || typeof body.type !== 'string') error(400, 'Ungültige Anfrage.');
	const bucket = body.type === 'draw' ? inkLimiter : limiter;
	if (!bucket.consume(player?.id ?? `host:${room.code}`)) error(429, 'Nicht so schnell!');
	const leads = host || (!!player && leaderOf(room)?.id === player.id);

	switch (body.type) {
		case 'answer': {
			if (!player) error(403, 'Antworten können nur Mitspieler.');
			const problem = submitAnswer(room, player, body.value);
			if (problem) return json({ ok: false, error: problem }, { status: 409 });
			return json({ ok: true });
		}
		case 'guess': {
			if (!player) error(403, 'Raten können nur Mitspieler.');
			const out = submitGuess(room, player, body.text);
			if ('error' in out) return json({ ok: false, error: out.error }, { status: 409 });
			return json({ ok: true, result: out.result });
		}
		case 'draw': {
			if (!player) error(403, 'Malen können nur Mitspieler.');
			const problem = draw(room, player, body);
			if (problem) return json({ ok: false, error: problem }, { status: 409 });
			return json({ ok: true });
		}
		case 'react': {
			if (!player) error(403, 'Reagieren können nur Mitspieler.');
			const problem = react(room, player, body.emoji);
			if (problem) return json({ ok: false, error: problem }, { status: 429 });
			return json({ ok: true });
		}
		case 'start': {
			if (!leads) error(403, 'Das Spiel startet die Spielleitung.');
			if (room.phase !== 'lobby' && room.phase !== 'podium') {
				return json({ ok: false, error: 'Es läuft schon ein Spiel.' }, { status: 409 });
			}
			const kind = isGameKind(body.game) ? body.game : null;
			if (!kind) error(400, 'Unbekanntes Spiel.');
			const level: Level = body.level === 'kinder' ? 'kinder' : 'alle';
			const problem = startGame(room, kind, Number(body.rounds), level);
			if (problem) return json({ ok: false, error: problem }, { status: 409 });
			return json({ ok: true });
		}
		case 'next': {
			if (!leads) error(403, 'Weiter geht es über die Spielleitung.');
			advance(room);
			return json({ ok: true });
		}
		case 'end': {
			if (!leads) error(403, 'Beenden kann die Spielleitung.');
			closeRoom(room.code);
			return json({ ok: true });
		}
		case 'kick': {
			if (!host) error(403, 'Hinauswerfen geht nur am Tablet.');
			if (typeof body.playerId === 'string') kickPlayer(room, body.playerId);
			return json({ ok: true });
		}
		case 'leave': {
			if (!player) error(403, 'Nicht dabei.');
			leaveRoom(room, player.id);
			clearPlayerCookie(event.cookies, event.url, room.code);
			return json({ ok: true });
		}
		default:
			error(400, 'Unbekannter Spielzug.');
	}
};
