import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { markListened, voiceAudio } from '#lib/server/together.js';

/** Sprachnachricht abspielen – für App und Tablet derselben Familie */
export const GET: RequestHandler = async ({ locals, params }) => {
	const family = locals.family ?? locals.deviceFamily;
	if (!family) error(401, 'Nicht angemeldet.');
	const file = await voiceAudio(family.id, params.id);
	if (!file) error(404, 'Nachricht nicht gefunden.');
	return new Response(new Uint8Array(file.data), {
		headers: {
			'content-type': file.mime,
			'content-length': String(file.data.byteLength),
			'cache-control': 'private, max-age=604800, immutable',
			'x-content-type-options': 'nosniff'
		}
	});
};

/** Angehört */
export const POST: RequestHandler = async ({ locals, params }) => {
	const family = locals.family ?? locals.deviceFamily;
	if (!family) error(401, 'Nicht angemeldet.');
	await markListened(family.id, params.id);
	return new Response(null, { status: 204 });
};
