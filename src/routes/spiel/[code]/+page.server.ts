import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { joinRoom, roomByCode } from '#lib/server/spieleabend.js';
import { setPlayerCookie, viewerOf } from '#lib/server/spieleabend-http.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { raw } from '#lib/server/validation.js';
import { AVATARS, normalizeCode } from '#lib/spieleabend.js';

/** Codes raten bremsen */
const limiter = new RateLimiter(60, 10 * 60_000);

/** Spieleabend am Handy: beitreten (ohne Konto) und dann mitspielen */
export const load: PageServerLoad = (event) => {
	event.setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	const code = normalizeCode(event.params.code);
	if (code !== event.params.code) redirect(303, `/spiel/${code}`);
	if (!limiter.consume(event.getClientAddress())) error(429, 'Bitte kurz warten.');
	const room = roomByCode(code);
	if (!room) error(404, 'Diesen Spieleabend gibt es nicht (mehr). Code am Fernseher prüfen!');
	const { player } = viewerOf(event, room);
	return {
		code,
		joined: !!player,
		avatars: AVATARS,
		taken: room.players.map((p) => p.avatar),
		suggestedName: event.locals.member?.displayName ?? ''
	};
};

export const actions: Actions = {
	join: async (event) => {
		if (!limiter.consume(event.getClientAddress())) {
			return fail(429, { error: 'Bitte kurz warten.' });
		}
		const room = roomByCode(event.params.code);
		if (!room) return fail(404, { error: 'Diesen Spieleabend gibt es nicht (mehr).' });
		if (viewerOf(event, room).player) return { joined: true };
		const form = await event.request.formData();
		const name = raw(form, 'name');
		if (!name.trim()) return fail(400, { error: 'Wie heißt du?', field: 'name' });
		const result = joinRoom(room, {
			name,
			avatar: raw(form, 'avatar'),
			memberId:
				event.locals.member && event.locals.member.familyId === room.familyId
					? event.locals.member.id
					: null
		});
		if (typeof result === 'string') return fail(409, { error: result });
		setPlayerCookie(event.cookies, event.url, room.code, result.token);
		return { joined: true };
	}
};
