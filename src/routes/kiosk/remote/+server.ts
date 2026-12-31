import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { takeRemote } from '#lib/server/remote.js';

/** Befehle vom Handy (Fernbedienung) abholen */
export const POST: RequestHandler = (event) => {
	const { device } = requireDevice(event);
	return json({ commands: takeRemote(device.id).map((q) => ({ cmd: q.cmd, from: q.from })) });
};
