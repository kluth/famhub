import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { SignInError, askSignIn } from '#lib/server/sign-in-requests.js';

const limiter = new RateLimiter(10, 10 * 60 * 1000);

/** Tablet: „Am Handy bestätigen“ – schickt der Person eine Mitteilung */
export const POST: RequestHandler = async (event) => {
	const { device } = requireDevice(event);
	const body = (await event.request.json().catch(() => ({}))) as { memberId?: unknown };
	const memberId = typeof body.memberId === 'string' ? body.memberId : '';
	if (!memberId) error(400, 'Wer?');
	if (!limiter.consume(device.id)) {
		return json(
			{ ok: false, error: 'Zu viele Anfragen. Bitte gleich noch einmal.' },
			{ status: 429 }
		);
	}
	try {
		const { id, sent } = await askSignIn(device, memberId);
		if (sent === 0) {
			return json({
				ok: true,
				id,
				hint: 'Auf dem Handy sind keine Mitteilungen an – bitte die FamHub-App öffnen.'
			});
		}
		return json({ ok: true, id });
	} catch (e) {
		if (e instanceof SignInError) return json({ ok: false, error: e.message }, { status: 400 });
		throw e;
	}
};
