import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { countOpened } from '#lib/server/push/stats.js';

/** Der Service Worker meldet: eine Mitteilung dieser Art wurde angetippt */
export const POST: RequestHandler = async (event) => {
	const { member } = requireFamilyMember(event);
	const body = (await event.request.json().catch(() => null)) as { kind?: unknown } | null;
	if (typeof body?.kind === 'string') await countOpened(member.id, body.kind);
	return json({ ok: true });
};
