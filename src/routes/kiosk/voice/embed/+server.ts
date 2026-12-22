import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { embedResponse } from '#lib/server/voice/speaker.js';

/** Stimm-Merkmal einer Aufnahme am Tablet (zum Anmelden und Einlernen) */
export const POST: RequestHandler = (event) => {
	const { device, family } = requireDevice(event);
	return embedResponse(event, family, `device:${device.id}`);
};
