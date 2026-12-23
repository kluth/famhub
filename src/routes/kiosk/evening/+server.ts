import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { toggleEveningStep } from '#lib/server/together.js';

const limiter = new RateLimiter(120, 5 * 60 * 1000);

/** Abendroutine am Tablet: `{ memberId, stepId }` abhaken bzw. zurücknehmen */
export const POST: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	if (!limiter.consume(device.id)) error(429, 'Zu viele Anfragen.');
	const body = (await event.request.json().catch(() => null)) as Record<string, unknown> | null;
	if (typeof body?.memberId !== 'string' || typeof body.stepId !== 'string') {
		error(400, 'Ungültige Anfrage.');
	}
	const result = await toggleEveningStep(family, body.memberId, body.stepId);
	return json({ ok: true, ...(result || { finished: false, points: 0 }) });
};
