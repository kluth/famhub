import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { completionPhoto } from '#lib/server/chores.js';

/** Nachweisfoto einer erledigten Aufgabe – nur für Eltern (?vorher für das Vorher-Foto) */
export const GET: RequestHandler = async (event) => {
	const { family } = requireParent(event);
	const before = event.url.searchParams.has('vorher');
	const photo = await completionPhoto(family.id, event.params.id, before);
	if (!photo) error(404, 'Kein Foto.');
	return new Response(new Uint8Array(photo.data), {
		headers: {
			'content-type': photo.mime,
			'cache-control': 'private, max-age=3600',
			'x-content-type-options': 'nosniff'
		}
	});
};
