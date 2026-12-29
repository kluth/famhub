import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { getTaxFile } from '#lib/server/tax-folder.js';

/** Beleg aus der Steuer-Mappe – nur für Eltern */
export const GET: RequestHandler = async (event) => {
	const { family } = requireParent(event);
	const file = await getTaxFile(family.id, event.params.id);
	if (!file) error(404, 'Beleg nicht gefunden.');
	const ext = file.mime === 'application/pdf' ? 'pdf' : file.mime.split('/')[1];
	const name = `${file.title.replace(/[^\p{L}\p{N} ._-]/gu, '_')}.${ext}`;
	return new Response(new Uint8Array(file.data), {
		headers: {
			'content-type': file.mime,
			'content-length': String(file.data.byteLength),
			'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
