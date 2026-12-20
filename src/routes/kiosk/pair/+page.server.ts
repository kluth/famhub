import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getOrAdvancePairing } from '#lib/server/pairing.js';

export const load: PageServerLoad = async ({ locals, cookies }) => {
	if (locals.device) redirect(303, '/kiosk');
	const state = await getOrAdvancePairing(cookies);
	if (!state || state.status === 'paired') redirect(303, '/kiosk');
	return { code: state.code, expiresAt: state.expiresAt };
};
