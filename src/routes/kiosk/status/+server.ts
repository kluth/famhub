import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { saveDeviceStatus } from '#lib/server/device-health.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { parseStatus } from '#lib/device-health.js';

const limiter = new RateLimiter(30, 60 * 60 * 1000);

/** Das Tablet meldet Akku und Selbsttest (beim Start und alle 10 Minuten) */
export const POST: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	if (!limiter.consume(device.id)) error(429, 'Zu viele Meldungen.');
	const status = parseStatus(await event.request.json().catch(() => null));
	if (!status) error(400, 'Kein Zustand');
	await saveDeviceStatus(device, family.timezone, status);
	return json({ ok: true });
};
