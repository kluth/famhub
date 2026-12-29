import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { babysitterActive } from '#lib/health.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { eveningFor, startEveningEarly, toggleEveningStep } from '#lib/server/together.js';

const limiter = new RateLimiter(120, 5 * 60 * 1000);

/** So lange nach dem Abendfenster lässt sich noch abhaken (wie im Schnellzugriff) */
const EVENING_GRACE_MINUTES = 60;

/**
 * Abendroutine am Tablet: `{ memberId, stepId }` abhaken bzw. zurücknehmen. Nur das Kind selbst,
 * ein Elternteil oder im Babysitter-Modus, und nur im Abendfenster – sonst holt sich jemand
 * nachmittags die Punkte oder hakt für die Geschwister ab.
 */
export const POST: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	if (!limiter.consume(device.id)) error(429, 'Zu viele Anfragen.');
	const body = (await event.request.json().catch(() => null)) as Record<string, unknown> | null;
	// Früher starten (die Kinder sind müde): nur Erwachsene oder im Babysitter-Modus
	if (body && 'start' in body) {
		const ids = Array.isArray(body.start)
			? body.start.filter((x): x is string => typeof x === 'string').slice(0, 12)
			: null;
		const adult = await getKioskMember(device);
		if (
			!babysitterActive(family.babysitterUntil) &&
			!(adult && (adult.role === 'parent' || adult.role === 'guest'))
		) {
			error(403, 'Früher starten können Mama oder Papa.');
		}
		return json({ ok: true, ...(await startEveningEarly(family, ids)) });
	}
	if (typeof body?.memberId !== 'string' || typeof body.stepId !== 'string') {
		error(400, 'Ungültige Anfrage.');
	}
	const memberId = body.memberId;
	const member = await getKioskMember(device);
	const allowed =
		babysitterActive(family.babysitterUntil) ||
		(!!member && (member.id === memberId || member.role === 'parent' || member.role === 'guest'));
	if (!allowed) error(403, 'Bitte zuerst unten auf dein Bild tippen.');
	const { children } = await eveningFor(family, new Date(), EVENING_GRACE_MINUTES);
	if (!children.some((c) => c.memberId === memberId)) {
		error(409, 'Die Abendroutine ist gerade nicht dran.');
	}
	const result = await toggleEveningStep(family, memberId, body.stepId);
	return json({ ok: true, ...(result || { finished: false, points: 0 }) });
};
