import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { answerSignIn, signInForMember } from '#lib/server/sign-in-requests.js';

export const load: PageServerLoad = async (event) => {
	const { member } = requireFamilyMember(event);
	const request = await signInForMember(event.params.id, member.id);
	if (!request) error(404, 'Diese Anfrage gibt es nicht (mehr).');
	const now = new Date();
	return {
		deviceName: request.deviceName,
		state: request.approvedAt
			? 'approved'
			: request.declinedAt
				? 'declined'
				: request.expiresAt <= now
					? 'expired'
					: 'open'
	};
};

async function answer(event: Parameters<Actions[string]>[0], approve: boolean) {
	const { member } = requireFamilyMember(event);
	if (!(await answerSignIn(event.params.id ?? '', member.id, approve))) {
		return fail(409, { error: 'Die Anfrage ist schon abgelaufen. Bitte am Tablet neu fragen.' });
	}
	return { done: approve ? 'Du bist jetzt am Tablet angemeldet.' : 'Abgelehnt.' };
}

export const actions: Actions = {
	approve: (event) => answer(event, true),
	decline: (event) => answer(event, false)
};
