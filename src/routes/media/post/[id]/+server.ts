import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPostPhoto } from '#lib/server/posts.js';

/** Foto einer Pinnwand-Nachricht (`?thumb` = Vorschau) – für App und Tablet derselben Familie. */
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const family = locals.family ?? locals.deviceFamily;
	if (!family) error(401, 'Nicht angemeldet.');
	const file = await getPostPhoto(family.id, params.id, url.searchParams.has('thumb'));
	if (!file) error(404, 'Foto nicht gefunden.');
	return new Response(new Uint8Array(file.bytes), {
		headers: {
			'content-type': file.mime,
			'content-length': String(file.bytes.byteLength),
			// Das Foto einer Nachricht ändert sich nie
			'cache-control': 'private, max-age=31536000, immutable',
			'x-content-type-options': 'nosniff'
		}
	});
};
