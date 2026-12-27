import { error, type RequestEvent } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getKioskMember } from '#lib/server/auth.js';
import { markListened, voiceAudio } from '#lib/server/together.js';
import { voicePlayableBy } from '#lib/together.js';

/**
 * Wer hört zu? Am Handy die angemeldete Person, am Tablet wer gerade per Bild angemeldet ist.
 * Nachrichten an jemand anderen gibt es nicht – sonst hört Ben Linas Nachrichten.
 */
async function listener(event: RequestEvent) {
	const { locals } = event;
	if (locals.family && locals.member) return { family: locals.family, viewer: locals.member };
	if (locals.device && locals.deviceFamily) {
		return { family: locals.deviceFamily, viewer: await getKioskMember(locals.device) };
	}
	error(401, 'Nicht angemeldet.');
}

async function playable(event: RequestEvent, id: string) {
	const { family, viewer } = await listener(event);
	const file = await voiceAudio(family.id, id);
	if (!file) error(404, 'Nachricht nicht gefunden.');
	if (!voicePlayableBy(file, viewer)) error(403, 'Diese Nachricht ist für jemand anderen.');
	return { family, file };
}

/** Sprachnachricht abspielen */
export const GET: RequestHandler = async (event) => {
	const { file } = await playable(event, event.params.id);
	return new Response(new Uint8Array(file.data), {
		headers: {
			'content-type': file.mime,
			'content-length': String(file.data.byteLength),
			// nicht im Browser-Cache: am Tablet hören sonst die Nächsten mit
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};

/** Angehört */
export const POST: RequestHandler = async (event) => {
	const { family } = await playable(event, event.params.id);
	await markListened(family.id, event.params.id);
	return new Response(null, { status: 204 });
};
