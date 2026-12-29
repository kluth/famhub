/**
 * Ältere Kinder bestimmen mit (P18): „Schwerer Tag“, Erkennung selbst pausieren oder löschen,
 * „Allein zu Hause“ und kein Veräppeln vor Fremden. Regeln in `#lib/child-self.ts`.
 */
import { and, desc, eq, gte } from 'drizzle-orm';
import { db } from './db/index.js';
import type { A11yProfile } from '#lib/a11y.js';
import {
	members,
	noticeLog,
	recognitionLog,
	type Device,
	type Family,
	type Member
} from './db/schema.js';
import { clearSamples } from './biometrics.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { kioskViewer } from './secrets.js';
import { todayFor } from './today.js';
import { addDays } from '#lib/chores/schedule.js';
import { zonedToUtc } from '#lib/time.js';
import { PARENT_SEEN_MS, aloneAtHome } from '#lib/child-self.js';

type Who = Pick<Member, 'id' | 'displayName' | 'role'>;

/** Nur Kinder melden ihre Wahl den Eltern – Erwachsene entscheiden für sich */
function tellParents(
	family: Pick<Family, 'id'>,
	who: Who,
	title: string,
	body: string,
	tag: string
) {
	if (who.role !== 'child') return;
	notify(
		{ familyId: family.id, onlyParents: true },
		{ kind: 'family', title, body, url: '/app/members', tag: `${tag}-${who.id}`, silent: true }
	);
}

/** „Schwerer Tag“ bis Mitternacht an (oder wieder aus) */
export async function setHardDay(
	family: Pick<Family, 'id' | 'timezone'>,
	who: Who,
	on: boolean,
	tell = true,
	now = new Date()
) {
	const until = on ? zonedToUtc(addDays(todayFor(family, now), 1), '00:00', family.timezone) : null;
	await db.update(members).set({ hardDayUntil: until }).where(eq(members.id, who.id));
	publish(family.id, 'members');
	if (on && tell) {
		tellParents(
			family,
			who,
			`💙 ${who.displayName} hat heute einen schweren Tag`,
			'FamHub lässt heute Necken und Vergleiche weg. Vielleicht einfach mal nachfragen.',
			'hard-day'
		);
	}
	return until;
}

/** Am Tablet nicht erkennen und nicht begrüßen (die Merkmale bleiben) */
export async function setRecognitionPaused(family: Pick<Family, 'id'>, who: Who, paused: boolean) {
	await db.update(members).set({ recognitionPaused: paused }).where(eq(members.id, who.id));
	publish(family.id, 'members');
	tellParents(
		family,
		who,
		paused
			? `🙈 ${who.displayName} möchte am Tablet gerade nicht erkannt werden`
			: `👋 ${who.displayName} wird am Tablet wieder erkannt`,
		paused
			? 'Kein Gesicht, keine Stimme, keine Begrüßung – bis es selbst wieder einschaltet.'
			: 'Gesicht und Stimme melden wieder an und begrüßen.',
		'recognition'
	);
}

/** „Vergiss mein Gesicht“: Gesicht und Stimme löschen */
export async function forgetMe(family: Pick<Family, 'id'>, who: Who) {
	await clearSamples(family.id, who.id, 'face');
	await clearSamples(family.id, who.id, 'voice');
	publish(family.id, 'members');
	tellParents(
		family,
		who,
		`🧹 ${who.displayName} hat Gesicht und Stimme am Tablet gelöscht`,
		'Das Tablet erkennt es erst wieder, wenn es neu eingelernt wird.',
		'forget'
	);
}

export async function setAloneHome(family: Pick<Family, 'id'>, who: Who, on: boolean) {
	await db.update(members).set({ aloneHome: on }).where(eq(members.id, who.id));
	publish(family.id, 'members');
}

/** Barrierefreiheitsprofil (P14) */
export async function setA11y(family: Pick<Family, 'id'>, who: Who, profile: A11yProfile) {
	await db.update(members).set(profile).where(eq(members.id, who.id));
	publish(family.id, 'members');
}

export async function setHidePoints(family: Pick<Family, 'id'>, who: Who, on: boolean) {
	await db.update(members).set({ hidePoints: on }).where(eq(members.id, who.id));
	publish(family.id, 'members');
}

/** Wann wurde zuletzt ein Elternteil am Tablet erkannt (Gesicht oder Stimme)? */
export async function lastParentSeen(familyId: string, now = new Date()): Promise<Date | null> {
	const [row] = await db
		.select({ at: recognitionLog.createdAt })
		.from(recognitionLog)
		.innerJoin(members, eq(members.id, recognitionLog.memberId))
		.where(
			and(
				eq(recognitionLog.familyId, familyId),
				eq(recognitionLog.outcome, 'ok'),
				eq(members.role, 'parent'),
				gte(recognitionLog.createdAt, new Date(now.getTime() - PARENT_SEEN_MS))
			)
		)
		.orderBy(desc(recognitionLog.createdAt))
		.limit(1);
	return row?.at ?? null;
}

/** Kind ist (allein) nach Hause gekommen: einmal am Tag eine stille Push an die Eltern */
export async function arrivedHome(
	family: Pick<Family, 'id' | 'timezone'>,
	who: Who,
	now = new Date()
): Promise<boolean> {
	const key = `alone:${who.id}:${todayFor(family, now)}`;
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId: family.id, key })
		.onConflictDoNothing()
		.returning({ key: noticeLog.key });
	if (!fresh) return false;
	notify(
		{ familyId: family.id, onlyParents: true },
		{
			kind: 'family',
			title: `🏠 ${who.displayName} ist da`,
			body: 'Am Tablet angekommen – ohne Ortung, nur weil es sich gemeldet hat.',
			url: '/app',
			tag: `alone-${who.id}`,
			silent: true
		}
	);
	return true;
}

/** Ist das Kind gerade allein zu Hause und möchte das gemeldet haben? */
export async function aloneArrival(
	family: Pick<Family, 'id'>,
	member: Pick<Member, 'role' | 'aloneHome'>,
	now = new Date()
) {
	if (member.role !== 'child' || !member.aloneHome) return false;
	return aloneAtHome(await lastParentSeen(family.id, now), now);
}

/** Sind gerade Gäste, Fremde oder Besuch vor dem Tablet? Dann wird niemand veräppelt. */
export async function outsidersAround(
	family: Pick<Family, 'id' | 'visitorsUntil' | 'partyUntil'>,
	device: Pick<Device, 'activeMemberId' | 'activeMemberExpiresAt' | 'presence'>,
	now = new Date()
): Promise<boolean> {
	const viewer = kioskViewer(device, family, now);
	if (viewer.kind === 'kiosk' && viewer.strangers) return true;
	const present = (viewer.kind === 'kiosk' && viewer.present) || [];
	if (!present.length) return false;
	const rows = await db
		.select({ id: members.id, role: members.role })
		.from(members)
		.where(eq(members.familyId, family.id));
	return rows.some((r) => present.includes(r.id) && r.role === 'guest');
}
