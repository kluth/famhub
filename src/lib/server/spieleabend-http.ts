/**
 * Spieleabend über HTTP: wer fragt (Gastgeber-Gerät oder Mitspieler-Cookie) und der Cookie.
 */
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { secureCookies } from './auth.js';
import { playerByToken, type Room } from './spieleabend.js';

const COOKIE_PREFIX = 'famhub_spiel_';
export const PLAYER_COOKIE_MAX_AGE = 6 * 60 * 60;

export function playerCookieName(code: string) {
	return `${COOKIE_PREFIX}${code}`;
}

export function setPlayerCookie(cookies: Cookies, url: URL, code: string, token: string) {
	cookies.set(playerCookieName(code), token, {
		path: `/spiel/${code}`,
		httpOnly: true,
		sameSite: 'lax',
		secure: secureCookies(url),
		maxAge: PLAYER_COOKIE_MAX_AGE
	});
}

export function clearPlayerCookie(cookies: Cookies, url: URL, code: string) {
	cookies.delete(playerCookieName(code), { path: `/spiel/${code}`, secure: secureCookies(url) });
}

/** Gastgeber ist das Gerät, das den Raum geöffnet hat; sonst der Mitspieler aus dem Cookie */
export function viewerOf(event: Pick<RequestEvent, 'locals' | 'cookies'>, room: Room) {
	const host = event.locals.device?.id === room.deviceId;
	const player = playerByToken(room, event.cookies.get(playerCookieName(room.code)));
	return { host, player };
}
