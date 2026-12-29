import { nightEndToday } from '#lib/server/time-profile.js';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { disguised, recognize } from '#lib/server/biometrics.js';
import { getFamilyMember } from '#lib/server/families.js';
import { quietState } from '#lib/server/quiet.js';
import { greetingFacts, quietNow, takeTurn, writeGreeting } from '#lib/server/greeting.js';
import { aloneArrival, arrivedHome, outsidersAround } from '#lib/server/child-self.js';
import { aloneGreeting } from '#lib/child-self.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { rememberSpoken } from '#lib/server/voice/speech.js';
import { MAX_PROBES, parseVectors } from '#lib/biometrics.js';

/** Das Tablet schickt höchstens alle paar Sekunden Bilder – großzügig, aber begrenzt */
const limiter = new RateLimiter(120, 15 * 60 * 1000);

/**
 * „Kamera bleibt an“: Das Tablet hat jemanden vor der Kamera gesehen und schickt die Merkmale.
 * Erkannte Personen werden begrüßt (je Person höchstens alle 3 Stunden), angemeldet wird dabei
 * niemand. Antwort: `{ say, name, memberId }` zum Vorlesen (das Tablet zeigt dazu die Karte der
 * Person), `{ say: null, name }` (erkannt, aber gerade
 * schon begrüßt) oder `{ say: null, name: null }` (niemand Bekanntes).
 */
export const POST: RequestHandler = async (event) => {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.startsWith('application/json')) error(415, 'JSON erwartet');
	const { device, family } = requireDevice(event);
	if (!limiter.consume(device.id)) error(429, 'Zu viele Anfragen.');
	if (!family.faceWatch || !family.voiceEnabled || !family.greetOnFace) {
		return json({ say: null, name: null, off: true });
	}
	const now = new Date();
	if (
		quietNow(family, now, await nightEndToday(family, now)) ||
		disguised(family, now) ||
		(await quietState(family, now))
	) {
		return json({ say: null, name: null, off: true });
	}
	const body = (await event.request.json().catch(() => ({}))) as { face?: unknown };
	const probes = parseVectors(body.face, 'face', MAX_PROBES);
	if (probes.length === 0) error(400, 'Keine Merkmale');
	const result = await recognize(family, 'face', probes, undefined, 'watch');
	if (!result.ok) return json({ say: null, name: null });
	const member = await getFamilyMember(family.id, result.memberId);
	if (!member) return json({ say: null, name: null });
	if (!takeTurn(family.id, member.id, now.getTime())) {
		return json({ say: null, name: member.displayName });
	}
	// Allein zu Hause (P18, vom Kind gewählt): leise Begrüßung mit Plan, stille Push an die Eltern
	if (await aloneArrival(family, member, now)) {
		const facts = await greetingFacts(family, member, now);
		const say = aloneGreeting(facts);
		await arrivedHome(family, member, now);
		return json({
			say,
			name: member.displayName,
			memberId: member.id,
			by: 'template',
			quiet: true
		});
	}
	const outsiders = await outsidersAround(family, device, now);
	const { text, by, tease } = await writeGreeting(family, member, now, { outsiders });
	rememberSpoken(device.id, text);
	return json({ say: text, name: member.displayName, memberId: member.id, by, tease });
};
