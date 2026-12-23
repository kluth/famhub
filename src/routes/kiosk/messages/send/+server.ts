import type { RequestHandler } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { receiveVoice } from '#lib/server/voice-upload.js';

/** Sprachnachricht vom Tablet an die Eltern (angemeldet: von wem) */
export const POST: RequestHandler = async (event) => {
	const { family, device } = requireDevice(event);
	const actor = await getKioskMember(device);
	return receiveVoice(event.request, family.id, {
		fromMemberId: actor?.id ?? null,
		fromDevice: true
	});
};
