import { connectionIssues } from '#lib/server/connections.js';
import { roomOfDevice } from '#lib/server/spieleabend.js';
import { statusText } from '#lib/connections.js';
import { listRoutines } from '#lib/server/routines.js';
import { tabletRoutines } from '#lib/server/voice/routine-run.js';
import type { LayoutServerLoad } from './$types';
import { kioskTrip } from '#lib/server/trip.js';
import { renderSVG } from 'uqr';
import { extendKioskMember, getKioskMember, requireDevice } from '#lib/server/auth.js';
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
import { kioskDoses, healthFlags } from '#lib/server/health.js';
import { babysitterActive } from '#lib/health.js';
import { eveningPlansFor, togetherFlags } from '#lib/server/together.js';
import { nightEndToday } from '#lib/server/time-profile.js';
import { listPlans, morningFor } from '#lib/server/morning.js';
import { eventsForDays } from '#lib/server/calendar.js';
import { kioskViewer } from '#lib/server/secrets.js';
import { companyMode } from '#lib/server/company.js';
import { localTime } from '#lib/time.js';
import { announcementsFor } from '#lib/server/announce.js';
import { allowsMember, effectiveProfile, normalizeProfile } from '#lib/device-profile.js';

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
		liveKey('together'),
		liveKey('morning'),
		liveKey('presence'),
		liveKey('announce')
	);
	const today = todayFor(family);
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
		choreBoard(family.id, today),
		balances(family.id),
		upcomingFor(family, 30, kioskViewer(device, family)),
		photoCount(family.id),
		readyMembers(family, 'face'),
		speakerModelReady() ? readyMembers(family, 'voice') : Promise.resolve<string[]>([]),
		travelFlags(family.id),
		healthFlags(family.id, today),
		togetherFlags(family)
	]);
	// Schnellzugriff: Fenster für Morgen und Abend (welche gerade dran sind, rechnet das Tablet)
	const [morning, evening, meds, nightEnd, morningPlans] = await Promise.all([
		eventsForDays(family, today, 1, kioskViewer(device, family)).then((events) =>
			morningFor(family, today, events, null)
		),
		eveningPlansFor(family),
		health.medications ? kioskDoses(family, device) : Promise.resolve(null),
		nightEndToday(family),
		listPlans(family.id)
	]);
	const leaving = morning.children.flatMap((c) => (c.leaveAt ? [c.leaveAt] : [])).sort();
	const enroll = pendingEnroll(device.id);
	// Aktivität verlängert die PIN-Anmeldung – aber nur, wenn sich niemand inzwischen abgemeldet hat
	const stillActive = activeMember ? await extendKioskMember(device.id, activeMember.id) : false;
	// Verbindungswächter: kleiner Punkt in der Kopfzeile, wenn etwas gestört ist
	const connections = statusText(await connectionIssues(family).catch(() => []));

	const now = new Date();
	const company = companyMode(family, now);
	const viewer = kioskViewer(device, family, now);
	// Ein Urlaubsgerät (auf Zeit gekoppelt) ist dort, wo die Familie gerade ist: kein
	// „Wir sind verreist“-Bildschirm
	const trip = device.lastDay ? { away: null, welcome: null } : await kioskTrip(family);
	// Geräteprofil (P14): Bereiche, Personen, Nachtruhe, Kamera/Mikro dieses Tablets
	const profile = normalizeProfile(device.profile);
	const live = effectiveProfile(profile, localTime(now, family.timezone));
	const here = (id: string) => allowsMember(profile, id);
	const faceHere = live.camera ? faceMembers.filter(here) : [];
	return {
		device: { id: device.id, name: device.name, lastDay: device.lastDay },
		today,
		deviceProfile: {
			kind: profile.kind,
			room: profile.room,
			areas: profile.areas as string[],
			members: profile.members,
			night: live.night,
			camera: live.camera,
			mic: live.mic
		},
		/** Besuch oder Party (P4) */
		company: company && {
			mode: company.mode,
			until: company.until.toISOString(),
			untilLabel: localTime(company.until, family.timezone)
		},
		/** „Wir sind verreist“ (P16): Bildschirm während der Reise, Willkommen am Rückkehrtag */
		trip,
		/** Kamera und Mikro aus bis … */
		cameraOffUntil:
			device.cameraOffUntil && device.cameraOffUntil > now
				? device.cameraOffUntil.toISOString()
				: null,
		/** Wer gerade im Raum ist (laut Kamera) */
		present: viewer.kind === 'kiosk' ? (viewer.present ?? []) : [],
		/** Besuch oder Unbekannte im Raum: Privates ausblenden */
		visitors: company?.mode !== 'party' && viewer.kind === 'kiosk' && !!viewer.strangers,
		connections,
		/** Lokale Ausweichadresse (P14) */
		localUrl: family.localUrl,
		/** Fernseher: QR-Code zur Handy-Fernbedienung */
		remoteQr:
			profile.kind === 'tv'
				? renderSVG(`${event.url.origin}/app/fernbedienung?d=${device.id}`, { border: 1 })
				: null,
		announcements: announcementsFor(family.id, device.id).map((a) => ({
			id: a.id,
			text: a.text,
			from: a.from,
			gong: a.gong,
			at: a.at
		})),
		candlesSince: family.candlesSince ? localTime(family.candlesSince, family.timezone) : null,
		family: publicFamily(family),
		members: familyMembers.map(publicMember),
		activeMemberId: stillActive && activeMember ? activeMember.id : null,
		/** Punktestand je Mitglied (nur wer schon Punkte gesammelt hat, nie wer sie ausblendet) */
		points: Object.fromEntries(
			Object.entries(points).filter(
				([id]) =>
					!familyMembers.some((m) => m.id === id && m.hidePoints) &&
					// Punkte privat (P12): nur die eigenen, Eltern sehen alle
					(!family.pointsPrivate ||
						(stillActive &&
							!!activeMember &&
							(activeMember.role === 'parent' || activeMember.id === id)))
			)
		),
		/** Wer sich per Gesicht bzw. Stimme anmelden kann */
		face: {
			members: faceHere,
			/** Kamera bleibt an und begrüßt, wen sie erkennt (braucht Sprache und Begrüßung) */
			watch:
				family.faceWatch &&
				family.voiceEnabled &&
				family.greetOnFace &&
				live.mic &&
				faceHere.length > 0,
			/** Gesten vor der Kamera (Daumen, offene Hand, Hand ans Ohr, Wischen) */
			gestures: family.gestures && live.camera
		},
		voiceId: { members: live.mic ? voiceMembers.filter(here) : [] },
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
			enabled: family.voiceEnabled && live.mic,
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
			// In den Ferien darf es länger dunkel bleiben
			nightEnd,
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
		/** Eigene Routinen als Knöpfe im Schnellzugriff */
		routines: tabletRoutines(await listRoutines(family.id)),
		/** Schnellzugriff unten rechts: Morgen-Fahrplan und Abendroutine von heute */
		quick: {
			day: today,
			morning:
				morning.window && leaving.length
					? { from: morning.window.from, until: morning.window.until, leaveAt: leaving[0] }
					: null,
			/** Laufender Spieleabend an diesem Gerät */
			party: partyOf(device.id),
			/** Kinder mit Morgenplan: „Morgenroutine starten“ geht jederzeit */
			morningKids: morningPlans.map((p) => p.memberId),
			evening: evening.children.map((c) => ({
				memberId: c.memberId,
				from: c.from,
				until: c.until,
				early: c.early,
				total: c.steps.length,
				done: c.steps.filter((s) => s.done).length
			})),
			/** Feste Einnahmezeiten heute (offen oder gegeben) */
			doses: (meds?.slots ?? []).map((d) => ({
				memberId: d.memberId,
				name: d.name,
				dose: d.dose,
				time: d.time,
				given: d.given
			}))
		},
		badges: {
			family: together.newVoice + together.openPolls,
			shopping: lists.reduce((sum, l) => sum + l.openCount, 0),
			chores: board.reduce((sum, c) => sum + c.slots.filter((s) => !s.done).length, 0)
		}
	};
};

/** Spieleabend fürs Schnellzugriff-Menü: nur Code und Anzahl, nichts über die Mitspieler */
function partyOf(deviceId: string) {
	const room = roomOfDevice(deviceId);
	return room ? { code: room.code, players: room.players.length } : null;
}
