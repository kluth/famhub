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

export const load: LayoutServerLoad = async (event) => {
	const { device, family } = requireDevice(event);
	event.depends(
		liveKey('members'),
		liveKey('family'),
		liveKey('devices'),
		liveKey('shopping'),
		liveKey('chores'),
		liveKey('calendar'),
		liveKey('photos')
	);
	const [familyMembers, activeMember, lists, board, points, special, photos] = await Promise.all([
		listFamilyMembers(family.id),
		getKioskMember(device),
		listLists(family.id),
		choreBoard(family.id, todayFor(family)),
		balances(family.id),
		upcomingFor(family, 30),
		photoCount(family.id)
	]);
	// Aktivität verlängert die PIN-Anmeldung
	if (activeMember) await setKioskMember(device.id, activeMember.id);

	return {
		device: { id: device.id, name: device.name },
		family: publicFamily(family),
		members: familyMembers.map(publicMember),
		activeMemberId: activeMember?.id ?? null,
		/** Punktestand je Mitglied (nur wer schon Punkte gesammelt hat) */
		points,
		/** Die nächsten besonderen Tage für die Kopfzeile */
		special: special.slice(0, 2),
		voice: {
			enabled: family.voiceEnabled,
			wakeWord: family.voiceWakeWord,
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
		badges: {
			shopping: lists.reduce((sum, l) => sum + l.openCount, 0),
			chores: board.reduce((sum, c) => sum + c.slots.filter((s) => !s.done).length, 0)
		}
	};
};
