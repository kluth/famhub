import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { primaryReachable } from '#lib/server/local-url.js';

/** Im Heimnetz (P14): Geht die Hauptadresse wieder? Dann zurück dorthin. */
export const GET: RequestHandler = async (event) => {
	requireDevice(event);
	const primary = event.url.origin;
	return json({ ok: await primaryReachable(primary), url: `${primary}/kiosk` });
};
