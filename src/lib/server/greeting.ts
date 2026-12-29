/**
 * Begrüßung nach der Anmeldung per Gesicht. Der Server merkt sich, wen ein Tablet gerade am
 * Gesicht erkannt hat; nur dann gibt es (einmal, danach Pause) eine Begrüßung. So lässt sich
 * über den Endpunkt weder beliebiger Text vorlesen noch das ElevenLabs-Konto leerspielen.
 */
import { hardDayActive, teaseAllowed } from '#lib/child-self.js';
import type { Family, Member } from './db/schema.js';
import { eventsForDays } from './calendar.js';
import { balances, choreBoard } from './chores.js';
import { listFamilyMembers } from './families.js';
import { todayFor } from './today.js';
import { aiAccess, aiText } from './ai/access.js';
import { getWeather } from './weather.js';
import { inNight } from '#lib/daypart.js';
import { memberViewer } from '#lib/calendar/filters.js';
import { localTime } from '#lib/time.js';
import {
	ageOn,
	cleanGreeting,
	GREETING_SYSTEM,
	greetingPrompt,
	isBirthday,
	shouldTease,
	teaseGreeting,
	TEASE_SYSTEM,
	templateGreeting,
	type GreetingFacts
} from '#lib/greeting.js';

/** So lange nach dem Erkennen darf das Tablet die Begrüßung abholen */
const CLAIM_MS = 2 * 60_000;
/** Dieselbe Person wird höchstens alle 3 Stunden begrüßt */
export const GREET_PAUSE_MS = 3 * 60 * 60_000;
const RECENT = 8;
const MAX_ENTRIES = 500;

const recognized = new Map<string, { memberId: string; at: number }>();
const greetedAt = new Map<string, number>();
const recentTexts = new Map<string, string[]>();

function trim<K, V>(map: Map<K, V>) {
	while (map.size > MAX_ENTRIES) map.delete(map.keys().next().value as K);
}

/** Am Gesicht erkannt und angemeldet (aufgerufen von /kiosk/session) */
export function noteFaceSignIn(deviceId: string, memberId: string, now = Date.now()) {
	recognized.set(deviceId, { memberId, at: now });
	trim(recognized);
}

/** Abgemeldet: eine noch nicht abgeholte Erkennung verfällt */
export function forgetFaceSignIn(deviceId: string) {
	recognized.delete(deviceId);
}

/**
 * Darf dieses Tablet jetzt jemanden begrüßen? Gibt die erkannte Person zurück und verbraucht
 * das Erkennen; null, wenn niemand frisch erkannt wurde oder die Pause noch läuft.
 */
export function claimGreeting(
	familyId: string,
	deviceId: string,
	signedIn: string | null,
	now = Date.now()
) {
	const seen = recognized.get(deviceId);
	recognized.delete(deviceId);
	if (!seen || now - seen.at > CLAIM_MS || seen.memberId !== signedIn) return null;
	return takeTurn(familyId, seen.memberId, now) ? seen.memberId : null;
}

/**
 * Ist diese Person wieder mit einer Begrüßung dran? (höchstens alle 3 Stunden, egal ob per
 * Anmeldung oder im Vorbeigehen erkannt)
 */
export function takeTurn(familyId: string, memberId: string, now = Date.now()): boolean {
	const key = `${familyId}:${memberId}`;
	const last = greetedAt.get(key);
	if (last !== undefined && now - last < GREET_PAUSE_MS) return false;
	greetedAt.set(key, now);
	trim(greetedAt);
	return true;
}

export function recentGreetings(memberId: string): string[] {
	return recentTexts.get(memberId) ?? [];
}

function remember(memberId: string, text: string) {
	recentTexts.set(memberId, [text, ...recentGreetings(memberId)].slice(0, RECENT));
	trim(recentTexts);
}

/** Nur für Tests */
export function resetGreetings() {
	recognized.clear();
	greetedAt.clear();
	recentTexts.clear();
}

const WEEKDAY = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });

export async function greetingFacts(
	family: Family,
	member: Member,
	now = new Date()
): Promise<GreetingFacts> {
	const today = todayFor(family, now);
	const [people, board, points, events, weather] = await Promise.all([
		listFamilyMembers(family.id),
		choreBoard(family.id, today),
		member.role === 'child' ? balances(family.id) : Promise.resolve({} as Record<string, number>),
		eventsForDays(family, today, 1, memberViewer(member.id)),
		getWeather(family.latitude, family.longitude, family.timezone).catch(() => null)
	]);
	const mine = board.filter((c) =>
		c.slots.some((s) => s.memberId === member.id || s.memberId === null)
	);
	const open = mine.filter((c) =>
		c.slots.some((s) => !s.done && (s.memberId === member.id || s.memberId === null))
	);
	const next = events
		.filter(
			(e) =>
				!e.allDay &&
				e.startAt > now &&
				(e.memberIds.includes(member.id) || e.calendarMemberId === member.id)
		)
		.sort((a, b) => a.startAt.getTime() - b.startAt.getTime())[0];
	return {
		name: member.displayName,
		child: member.role === 'child',
		age: ageOn(member.birthday, today),
		time: localTime(now, family.timezone),
		weekday: WEEKDAY.format(new Date(`${today}T12:00:00Z`)),
		birthdayToday: isBirthday(member.birthday, today),
		otherBirthdays: people
			.filter((p) => p.id !== member.id && isBirthday(p.birthday, today))
			.map((p) => p.displayName),
		nextEvent: next
			? {
					title: next.title.slice(0, 80),
					time: localTime(next.startAt, family.timezone),
					inMinutes: Math.round((next.startAt.getTime() - now.getTime()) / 60_000)
				}
			: null,
		openChores: open.slice(0, 5).map((c) => c.title.slice(0, 60)),
		choresDone: mine.length > 0 && open.length === 0,
		// „Ab 10“: wer Punkte ausgeblendet hat, hört auch keine (P18)
		points: member.role === 'child' && !member.hidePoints ? (points[member.id] ?? 0) : null,
		weather: weather
			? { temperature: weather.current.temperature, label: weather.current.label }
			: null
	};
}

/** In der Nachtruhe bleibt das Tablet still */
export function quietNow(
	family: Pick<Family, 'nightStart' | 'nightEnd' | 'timezone'>,
	now: Date,
	/** Ende der Nachtruhe heute (Ferienprofil), sonst das übliche */
	nightEnd = family.nightEnd
) {
	const hour = Number(localTime(now, family.timezone).slice(0, 2));
	return inNight(hour, family.nightStart, nightEnd);
}

/**
 * Begrüßung schreiben: mit der KI, wenn eingerichtet (API-Schlüssel oder Abo); sonst (oder bei
 * Fehlern) aus Bausteinen. Je nach Einstellung freundlich oder liebevoll frech.
 */
export async function writeGreeting(
	family: Family,
	member: Member,
	now = new Date(),
	/** Gäste, Fremde oder Besuch vor dem Tablet: dann nie veräppeln (P18) */
	opts: { outsiders?: boolean } = {}
): Promise<{ text: string; by: 'ai' | 'template'; tease: boolean }> {
	const facts = await greetingFacts(family, member, now);
	const recent = recentGreetings(member.id);
	const tease = teaseAllowed(shouldTease(family.greetStyle, member.teaseOk, facts.birthdayToday), {
		hardDay: hardDayActive(member.hardDayUntil, now),
		outsiders: !!opts.outsiders
	});
	const ai = await aiAccess(family);
	if (ai) {
		const raw = await aiText(
			ai,
			tease ? TEASE_SYSTEM : GREETING_SYSTEM,
			greetingPrompt(facts, recent)
		);
		const text = raw ? cleanGreeting(raw, facts.name) : null;
		if (text) {
			remember(member.id, text);
			return { text, by: 'ai', tease };
		}
	}
	const text = tease ? teaseGreeting(facts, recent) : templateGreeting(facts, recent);
	remember(member.id, text);
	return { text, by: 'template', tease };
}
