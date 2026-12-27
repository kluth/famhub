import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { signInStatus } from '#lib/server/sign-in-requests.js';

/** Tablet fragt nach, ob schon bestätigt wurde */
export const GET: RequestHandler = async (event) => {
	const { device } = requireDevice(event);
	const status = await signInStatus(device.id, event.params.id);
	if (!status) error(404, 'Nicht gefunden.');
	return json({ status }, { headers: { 'cache-control': 'no-store' } });
};
