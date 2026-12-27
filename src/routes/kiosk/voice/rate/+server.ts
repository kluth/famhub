import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { addRating } from '#lib/server/ratings.js';
import { RateLimiter } from '#lib/server/rate-limit.js';

const limiter = new RateLimiter(120, 60 * 60_000);

/** Daumen hoch/runter zur letzten Antwort am Tablet (Geste oder Knopf) */
export const POST: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	if (!limiter.consume(device.id)) error(429, 'Zu viele Bewertungen');
	const body = (await event.request.json().catch(() => ({}))) as Record<string, unknown>;
	const value = body.value === 1 || body.value === -1 ? body.value : null;
	const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
	const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
	if (!value || !answer) error(400, 'Ungültige Bewertung');
	const member = await getKioskMember(device);
	await addRating({ familyId: family.id, memberId: member?.id ?? null, subject, answer, value });
	return json({ ok: true, say: value === 1 ? 'Freut mich!' : 'Okay, merk ich mir.' });
};
