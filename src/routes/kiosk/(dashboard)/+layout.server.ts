import type { LayoutServerLoad } from './$types';
import { getKioskMember, requireDevice, setKioskMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicFamily, publicMember } from '#lib/server/public.js';
import { listLists } from '#lib/server/shopping.js';
import { balances, choreBoard } from '#lib/server/chores.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { upcomingFor } from '#lib/server/special-days.js';
import { serverHears, serverSpeaks } from '#lib/server/voice/speech.js';
import { photoCount } from '#lib/server/photos.js';
import { readyMembers } from '#lib/server/biometrics.js';
import { pendingEnroll } from '#lib/server/enroll.js';
import { speakerModelReady } from '#lib/server/voice/speaker.js';
import { travelFlags } from '#lib/server/travel.js';
import { healthFlags } from '#lib/server/health.js';
import { babysitterActive } from '#lib/health.js';
import { togetherFlags } from '#lib/server/together.js';

export const load: LayoutServerLoad = async (event) => {
	const { device, family } = requireDevice(event);
	event.depends(
		liveKey('members'),
		liveKey('family'),
		liveKey('devices'),
		liveKey('shopping'),
		liveKey('chores'),
		liveKey('calendar'),
		liveKey('photos'),
		liveKey('enroll'),
		liveKey('travel'),
		liveKey('health'),
		liveKey('together')
	);
	const [
		familyMembers,
		activeMember,
		lists,
		board,
		points,
		special,
		photos,
		faceMembers,
		voiceMembers,
		travel,
		health,
		together
	] = await Promise.all([
		listFamilyMembers(family.id),
		getKioskMember(device),
		listLists(family.id),
		choreBoard(family.id, todayFor(family)),
		balances(family.id),
		upcomingFor(family, 30),
		photoCount(family.id),
		readyMembers(family, 'face'),
		speakerModelReady() ? readyMembers(family, 'voice') : Promise.resolve<string[]>([]),
		travelFlags(family.id),
		healthFlags(family.id, todayFor(family)),
		togetherFlags(family.id)
	]);
	const enroll = pendingEnroll(device.id);
	// Aktivität verlängert die PIN-Anmeldung
	if (activeMember) await setKioskMember(device.id, activeMember.id);

	return {
		device: { id: device.id, name: device.name },
		family: publicFamily(family),
		members: familyMembers.map(publicMember),
		activeMemberId: activeMember?.id ?? null,
		/** Punktestand je Mitglied (nur wer schon Punkte gesammelt hat) */
		points,
		/** Wer sich per Gesicht bzw. Stimme anmelden kann */
		face: {
			members: faceMembers,
			/** Kamera bleibt an und begrüßt, wen sie erkennt (braucht Sprache und Begrüßung) */
			watch: family.faceWatch && family.voiceEnabled && family.greetOnFace && faceMembers.length > 0
		},
		voiceId: { members: voiceMembers },
		/** Vom Handy angestoßen: Gesicht/Stimme einer Person hier einlernen */
		enroll: enroll && {
			token: enroll.token,
			memberId: enroll.memberId,
			name: enroll.name,
			kind: enroll.kind
		},
		/** Die nächsten besonderen Tage für die Kopfzeile */
		special: special.slice(0, 2),
		voice: {
			enabled: family.voiceEnabled,
			wakeWord: family.voiceWakeWord,
			names: familyMembers.map((m) => m.displayName),
			server: serverHears(family),
			/** Liest der Server die Antworten vor (Piper/ElevenLabs), oder das Tablet selbst? */
			speech: serverSpeaks(family),
			modelUrl: '/voice/vosk-model-small-de-0.15.tar.gz'
		},
		screensaver: {
			minutes: family.screensaverMinutes,
			seconds: family.slideSeconds,
			nightStart: family.nightStart,
			nightEnd: family.nightEnd,
			photos
		},
		/** Schule & Unterwegs: nur eingerichtete Bereiche erscheinen in der Leiste */
		travel,
		/** Gesundheit in der Leiste: laufende Medikamente oder Pollen für jemanden */
		health:
			health.medications ||
			(family.pollenRegion !== null && familyMembers.some((m) => m.pollenAllergies.length > 0)),
		/** Babysitter-Modus: bis wann (ISO), sonst null */
		babysitterUntil:
			babysitterActive(family.babysitterUntil) && family.babysitterUntil
				? family.babysitterUntil.toISOString()
				: null,
		/** Aufsteh-Ampel: Aufstehzeiten je Kind – der Zustand wird im Browser berechnet */
		ampel: together.ampel,
		/** Schlafenszeiten der Kinder: ab 3 Stunden vor der frühesten wird es abends warm und dunkler */
		bedtimes: familyMembers.flatMap((m) => (m.role === 'child' && m.bedtime ? [m.bedtime] : [])),
		badges: {
			family: together.newVoice + together.openPolls,
			shopping: lists.reduce((sum, l) => sum + l.openCount, 0),
			chores: board.reduce((sum, c) => sum + c.slots.filter((s) => !s.done).length, 0)
		}
	};
};
