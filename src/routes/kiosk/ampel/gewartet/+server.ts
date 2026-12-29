import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { ampelWaited } from '#lib/server/little-ones.js';
import { FormError } from '#lib/server/validation.js';

/** „Ich hab gewartet!“ – Sterne, wenn die Ampel grün ist (einmal am Morgen, P12) */
export const POST: RequestHandler = async (event) => {
	const { family } = requireDevice(event);
	const body = (await event.request.json().catch(() => null)) as { memberId?: unknown } | null;
	if (typeof body?.memberId !== 'string') error(400, 'memberId fehlt');
	try {
		const { points, name } = await ampelWaited(family, body.memberId);
		return json({
			points,
			say: points
				? `Super gewartet, ${name}! Dafür gibt es ${points} ${points === 1 ? 'Stern' : 'Sterne'}. Guten Morgen!`
				: `Guten Morgen, ${name}! Deine Sterne fürs Warten hast du heute schon.`
		});
	} catch (e) {
		if (e instanceof FormError) return json({ points: 0, say: e.message }, { status: 409 });
		throw e;
	}
};
