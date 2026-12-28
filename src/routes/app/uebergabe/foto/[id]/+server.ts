import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { sitterPhoto } from '#lib/server/handover.js';

/** Foto vom Haussitter – nur für Eltern */
export const GET: RequestHandler = async (event) => {
	const { family } = requireParent(event);
	const photo = await sitterPhoto(family.id, event.params.id);
	if (!photo) error(404, 'Kein Foto.');
	return new Response(new Uint8Array(photo.data), {
		headers: {
			'content-type': photo.mime,
			'cache-control': 'private, max-age=3600',
			'x-content-type-options': 'nosniff'
		}
	});
};
