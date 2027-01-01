import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { isRoomCode, normalizeCode } from '#lib/spieleabend.js';

/** Spieleabend ohne QR-Code: Code vom Fernseher eintippen */
export const load: PageServerLoad = ({ url, setHeaders }) => {
	setHeaders({ 'x-robots-tag': 'noindex' });
	const raw = url.searchParams.get('code');
	if (raw === null) return { wrong: false };
	const code = normalizeCode(raw);
	if (isRoomCode(code)) redirect(303, `/spiel/${code}`);
	return { wrong: true };
};
