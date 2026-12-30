import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getTile } from '#lib/server/maps.js';
import { validTile } from '#lib/maps.js';

/**
 * Kartenbild für die Termin-Karte – nur für App und Tablet einer Familie mit eingeschalteter Karte.
 * Der Server holt es beim eingestellten Kartendienst und hält es vor.
 */
export const GET: RequestHandler = async ({ locals, params }) => {
	const family = locals.family ?? locals.deviceFamily;
	if (!family) error(401, 'Nicht angemeldet.');
	if (!family.mapsEnabled) error(404, 'Die Karte ist ausgeschaltet.');
	const [z, x, y] = [params.z, params.x, params.y].map(Number);
	if (!validTile(z, x, y)) error(404, 'Dieses Kartenbild gibt es nicht.');
	try {
		const tile = await getTile(z, x, y);
		return new Response(new Uint8Array(tile.body), {
			headers: {
				'content-type': tile.type,
				'cache-control': 'private, max-age=604800',
				'x-content-type-options': 'nosniff'
			}
		});
	} catch {
		error(502, 'Kartendienst nicht erreichbar.');
	}
};
