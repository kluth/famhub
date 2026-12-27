import { error } from '@sveltejs/kit';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { RequestHandler } from './$types';
import { requireServerAdmin } from '#lib/server/auth.js';
import { updateBackupPath } from '#lib/server/update.js';

/** Sicherung vor einem Update herunterladen – nur für Server-Admins */
export const GET: RequestHandler = async (event) => {
	requireServerAdmin(event);
	const path = updateBackupPath(event.params.name);
	if (!path) error(404, 'Nicht gefunden.');
	const info = await stat(path).catch(() => null);
	if (!info?.isFile()) error(404, 'Nicht gefunden.');
	return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, {
		headers: {
			'content-type': 'application/gzip',
			'content-length': String(info.size),
			'content-disposition': `attachment; filename="${event.params.name}"`,
			'cache-control': 'private, no-store'
		}
	});
};
