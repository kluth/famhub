import type { RequestHandler } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { receiveVoice } from '#lib/server/voice-upload.js';

/** Sprachnachricht vom Handy ans Tablet */
export const POST: RequestHandler = async (event) => {
	const { family, member } = requireFamilyMember(event);
	return receiveVoice(event.request, family.id, { fromMemberId: member.id, fromDevice: false });
};
