import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { eventsForDays } from '#lib/server/calendar.js';
import { db } from '#lib/server/db/index.js';
import { members } from '#lib/server/db/schema.js';
import {
	claimAnnouncement,
	morningAnnouncement,
	morningFor,
	toggleProgress
} from '#lib/server/morning.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { quietState } from '#lib/server/quiet.js';
import { todayFor } from '#lib/server/today.js';
import { rememberSpoken } from '#lib/server/voice/speech.js';
import { getWeather } from '#lib/server/weather.js';
import { KIOSK_VIEWER } from '#lib/calendar/filters.js';
import { eq } from 'drizzle-orm';

const limiter = new RateLimiter(120, 5 * 60 * 1000);

/**
 * Morgen am Tablet.
 * - `{ toggle: 'steps' | 'packed', memberId, key }`: Schritt oder Sache abhaken
 * - `{ announce: true }`: Ansage bei der ersten Bewegung (einmal am Tag je Tablet)
 */
export const POST: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	if (!limiter.consume(device.id)) error(429, 'Zu viele Anfragen.');
	const body = (await event.request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body) error(400, 'Ungültige Anfrage.');
	const day = todayFor(family);

	if (body.toggle === 'steps' || body.toggle === 'packed') {
		if (typeof body.memberId !== 'string' || typeof body.key !== 'string') {
			error(400, 'Ungültige Anfrage.');
		}
		const ok = await toggleProgress(family.id, body.memberId, day, body.toggle, body.key);
		return json({ ok });
	}

	if (body.announce === true) {
		if (!family.morningAnnounce) return json({ say: null });
		// Leise-Modus (P14): später noch einmal versuchen
		if (await quietState(family)) return json({ say: null });
		const [weather, events, people] = await Promise.all([
			getWeather(family.latitude, family.longitude, family.timezone),
			eventsForDays(family, day, 1, KIOSK_VIEWER),
			db
				.select({ id: members.id, name: members.displayName })
				.from(members)
				.where(eq(members.familyId, family.id))
		]);
		const view = await morningFor(family, day, events, weather);
		if (!view.active) return json({ say: null });
		const say = morningAnnouncement(view, new Map(people.map((p) => [p.id, p.name])), weather);
		if (!say || !claimAnnouncement(device.id, day)) return json({ say: null });
		rememberSpoken(device.id, say);
		return json({ say });
	}

	error(400, 'Ungültige Anfrage.');
};
