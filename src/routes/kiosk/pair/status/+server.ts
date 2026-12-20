import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getOrAdvancePairing } from '#lib/server/pairing.js';

/** Wird vom Tablet alle paar Sekunden abgefragt, bis ein Elternteil den Code bestätigt hat. */
export const GET: RequestHandler = async ({ locals, cookies }) => {
	if (locals.device) return json({ status: 'paired' });
	const state = await getOrAdvancePairing(cookies, false);
	return json({ status: state?.status ?? 'expired' }, { headers: { 'cache-control': 'no-store' } });
};
