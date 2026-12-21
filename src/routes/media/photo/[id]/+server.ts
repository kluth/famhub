import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPhotoFile } from '#lib/server/photos.js';

/** Foto bzw. Vorschaubild (`?thumb`) – für Eltern-App und gekoppeltes Tablet derselben Familie. */
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const family = locals.family ?? locals.deviceFamily;
	if (!family) error(401, 'Nicht angemeldet.');
	const file = await getPhotoFile(family.id, params.id, url.searchParams.has('thumb'));
	if (!file) error(404, 'Foto nicht gefunden.');
	return new Response(new Uint8Array(file.bytes), {
		headers: {
			'content-type': file.mime,
			'content-length': String(file.bytes.byteLength),
			// Ein Foto ändert sich nie (neue ID je Foto)
			'cache-control': 'private, max-age=31536000, immutable',
			'x-content-type-options': 'nosniff'
		}
	});
};
