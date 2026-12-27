import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { hidePhoto } from '#lib/server/memories.js';

/** Daumen runter in der Diashow: dieses Foto nicht mehr zeigen (in der App wieder einblendbar) */
export const POST: RequestHandler = async (event) => {
	const { family } = requireDevice(event);
	const body = (await event.request.json().catch(() => null)) as { id?: unknown } | null;
	const id = typeof body?.id === 'string' ? body.id : '';
	if (!(await hidePhoto(family.id, id))) error(404, 'Foto nicht gefunden.');
	return json({ ok: true });
};
