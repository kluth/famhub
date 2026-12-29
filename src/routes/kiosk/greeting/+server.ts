import { nightEndToday } from '#lib/server/time-profile.js';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { getFamilyMember } from '#lib/server/families.js';
import { quietState } from '#lib/server/quiet.js';
import { claimGreeting, greetingFacts, quietNow, writeGreeting } from '#lib/server/greeting.js';
import { aloneArrival, arrivedHome, outsidersAround } from '#lib/server/child-self.js';
import { aloneGreeting } from '#lib/child-self.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { rememberSpoken } from '#lib/server/voice/speech.js';

const limiter = new RateLimiter(30, 15 * 60 * 1000);

/**
 * Begrüßung nach der Anmeldung per Gesicht: `{ say }` zum Vorlesen (über /kiosk/voice/speech,
 * also mit ElevenLabs, falls eingestellt) oder `{ say: null }`. Nur direkt nach dem Erkennen,
 * je Person höchstens alle 3 Stunden und nicht in der Nachtruhe.
 */
export const POST: RequestHandler = async (event) => {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.startsWith('application/json')) error(415, 'JSON erwartet');
	const { device, family } = requireDevice(event);
	if (!limiter.consume(device.id)) error(429, 'Zu viele Anfragen.');
	if (!family.voiceEnabled || !family.greetOnFace) return json({ say: null });
	const now = new Date();
	if (quietNow(family, now, await nightEndToday(family, now)) || (await quietState(family, now))) {
		return json({ say: null });
	}
	// Nur wer gerade (noch) angemeldet ist – nach dem Abmelden verfällt die Erkennung
	const active = await getKioskMember(device);
	const memberId = claimGreeting(family.id, device.id, active?.id ?? null, now.getTime());
	if (!memberId) return json({ say: null });
	const member = await getFamilyMember(family.id, memberId);
	if (!member) return json({ say: null });
	if (await aloneArrival(family, member, now)) {
		const say = aloneGreeting(await greetingFacts(family, member, now));
		await arrivedHome(family, member, now);
		return json({ say, by: 'template', quiet: true });
	}
	const outsiders = await outsidersAround(family, device, now);
	const { text, by } = await writeGreeting(family, member, now, { outsiders });
	rememberSpoken(device.id, text);
	return json({ say: text, by });
};
