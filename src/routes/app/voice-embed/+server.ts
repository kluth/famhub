import type { RequestHandler } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { embedResponse } from '#lib/server/voice/speaker.js';

/** Stimm-Merkmal einer Aufnahme mit dem Handy (Einlernen durch die Eltern) */
export const POST: RequestHandler = (event) => {
	const { family, member } = requireParent(event);
	return embedResponse(event, family, `member:${member.id}`);
};
