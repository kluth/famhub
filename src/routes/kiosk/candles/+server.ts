import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { setCandles } from '#lib/server/candles.js';

/** Kerzen-Wächter am Tablet an- oder ausschalten (DZ-08) – darf jede und jeder */
export const POST: RequestHandler = async (event) => {
	const { family } = requireDevice(event);
	const body: unknown = await event.request.json().catch(() => ({}));
	const on = typeof body === 'object' && body !== null && (body as { on?: unknown }).on === true;
	await setCandles(family.id, on);
	return json({ on });
};
