import { forget } from './voice/memory.js';
import { guestActive, parentMayAct, type SignInVia } from '#lib/roles.js';
import { and, asc, eq, gt, isNull, or } from 'drizzle-orm';
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { error, redirect } from '@sveltejs/kit';
import { db } from './db';
import {
	devicePairings,
	devices,
	families,
	members,
	sessions,
	users,
	type Device,
	type Family,
	type Member,
	type Session,
	type User
} from './db/schema';
import { generateToken, hashToken } from './crypto';
import { deviceLabel } from './push/endpoints.js';

const DAY = 24 * 60 * 60 * 1000;
export const SESSION_TTL_MS = 30 * DAY;
export const DEVICE_COOKIE_MAX_AGE_S = 400 * 24 * 60 * 60; // Browser-Maximum
/** Wie lange ein per PIN angemeldetes Mitglied am Tablet aktiv bleibt (wird bei Aktivität verlängert). */
export const KIOSK_MEMBER_TTL_MS = 2 * 60 * 1000;

export const SESSION_COOKIE = 'fh_session';
export const DEVICE_COOKIE = 'fh_device';
export const PAIRING_COOKIE = 'fh_pairing';

// ---------------------------------------------------------------------------
// Benutzer-Sitzungen (Erwachsene)
// ---------------------------------------------------------------------------

const SEEN_EVERY_MS = 10 * 60_000;

export async function createSession(
	userId: string,
	activeFamilyId: string | null = null,
	label = ''
) {
	const token = generateToken();
	const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
	await db.insert(sessions).values({
		id: hashToken(token),
		userId,
		activeFamilyId,
		expiresAt,
		label: label.slice(0, 60),
		lastSeenAt: new Date()
	});
	return { token, expiresAt };
}

/**
 * Cookies nur dann als `Secure` markieren, wenn FamHub per https läuft. So klappt die Anmeldung
 * auch im Heimnetz ohne Zertifikat (z. B. http://192.168.1.10:3000).
 */
export function secureCookies(url: URL): boolean {
	return url.protocol === 'https:';
}

export function setSessionCookie(
	cookies: Cookies,
	token: string,
	expiresAt: Date,
	secure: boolean
) {
	cookies.set(SESSION_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure,
		expires: expiresAt
	});
}

export async function startSession(event: RequestEvent, userId: string) {
	const { token, expiresAt } = await createSession(
		userId,
		null,
		deviceLabel(event.request.headers.get('user-agent'))
	);
	setSessionCookie(event.cookies, token, expiresAt, secureCookies(event.url));
}

/** Validiert ein Sitzungs-Token und verlängert die Sitzung, wenn sie zur Hälfte abgelaufen ist. */
export async function validateSessionToken(
	token: string
): Promise<{ session: Session; user: User } | null> {
	const id = hashToken(token);
	const [row] = await db
		.select({ session: sessions, user: users })
		.from(sessions)
		.innerJoin(users, eq(sessions.userId, users.id))
		.where(eq(sessions.id, id));
	if (!row) return null;

	const now = Date.now();
	if (row.session.expiresAt.getTime() <= now) {
		await db.delete(sessions).where(eq(sessions.id, id));
		return null;
	}
	const extend = row.session.expiresAt.getTime() - now < SESSION_TTL_MS / 2;
	// „Zuletzt aktiv“ höchstens alle 10 Minuten schreiben
	const seen = (row.session.lastSeenAt?.getTime() ?? 0) < now - SEEN_EVERY_MS;
	if (extend || seen) {
		if (extend) row.session.expiresAt = new Date(now + SESSION_TTL_MS);
		row.session.lastSeenAt = new Date(now);
		await db
			.update(sessions)
			.set({ expiresAt: row.session.expiresAt, lastSeenAt: row.session.lastSeenAt })
			.where(eq(sessions.id, id));
	}
	return row;
}

export async function invalidateSession(sessionId: string) {
	await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export async function invalidateUserSessions(userId: string, exceptSessionId?: string) {
	const all = await db
		.select({ id: sessions.id })
		.from(sessions)
		.where(eq(sessions.userId, userId));
	for (const s of all) if (s.id !== exceptSessionId) await invalidateSession(s.id);
}

/**
 * Ermittelt die aktive Familie der Sitzung. Fällt auf die erste Mitgliedschaft zurück,
 * wenn keine gesetzt ist oder der Benutzer nicht (mehr) Mitglied ist.
 */
export async function resolveActiveFamily(
	session: Session,
	user: User
): Promise<{ family: Family; member: Member } | null> {
	const memberships = await db
		.select({ family: families, member: members })
		.from(members)
		.innerJoin(families, eq(members.familyId, families.id))
		.where(and(eq(members.userId, user.id), isNull(families.disabledAt)))
		.orderBy(asc(members.createdAt));
	if (memberships.length === 0) return null;

	const active = memberships.find((m) => m.family.id === session.activeFamilyId) ?? memberships[0];
	if (active.family.id !== session.activeFamilyId) {
		await db
			.update(sessions)
			.set({ activeFamilyId: active.family.id })
			.where(eq(sessions.id, session.id));
	}
	return active;
}

// ---------------------------------------------------------------------------
// Kiosk-Geräte
// ---------------------------------------------------------------------------

export function setDeviceCookie(cookies: Cookies, token: string, secure: boolean) {
	cookies.set(DEVICE_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure,
		maxAge: DEVICE_COOKIE_MAX_AGE_S
	});
}

export async function validateDeviceToken(
	token: string
): Promise<{ device: Device; family: Family } | null> {
	const [row] = await db
		.select({ device: devices, family: families })
		.from(devices)
		.innerJoin(families, eq(devices.familyId, families.id))
		.where(
			and(
				// Auch der Schlüssel für die lokale Ausweichadresse (P14)
				or(eq(devices.tokenHash, hashToken(token)), eq(devices.altTokenHash, hashToken(token))),
				isNull(devices.revokedAt),
				// Kopplung auf Zeit (Urlaubsgerät) abgelaufen: gilt nicht mehr
				or(isNull(devices.expiresAt), gt(devices.expiresAt, new Date())),
				isNull(families.disabledAt)
			)
		);
	if (!row) return null;

	// lastSeenAt höchstens alle 5 Minuten schreiben
	const now = new Date();
	if (!row.device.lastSeenAt || now.getTime() - row.device.lastSeenAt.getTime() > 5 * 60_000) {
		await db.update(devices).set({ lastSeenAt: now }).where(eq(devices.id, row.device.id));
	}
	return row;
}

/** Das per PIN am Tablet angemeldete Mitglied, falls die Anmeldung noch gültig ist. */
export async function getKioskMember(device: Device): Promise<Member | null> {
	if (!device.activeMemberId || !device.activeMemberExpiresAt) return null;
	if (device.activeMemberExpiresAt <= new Date()) return null;
	const [member] = await db
		.select()
		.from(members)
		.where(and(eq(members.id, device.activeMemberId), eq(members.familyId, device.familyId)));
	if (!member || !guestActive(member, new Date())) return null;
	return member;
}

export async function setKioskMember(
	deviceId: string,
	memberId: string | null,
	via: SignInVia = 'tap'
) {
	// Jemand anderes am Tablet: das laufende Gespräch gehört nicht mehr zu ihm
	const [before] = await db
		.select({ id: devices.activeMemberId })
		.from(devices)
		.where(eq(devices.id, deviceId));
	if (before && before.id !== memberId) forget(deviceId);
	await db
		.update(devices)
		.set({
			activeMemberId: memberId,
			activeMemberExpiresAt: memberId ? new Date(Date.now() + KIOSK_MEMBER_TTL_MS) : null,
			activeMemberVia: memberId ? via : null
		})
		.where(eq(devices.id, deviceId));
}

/**
 * Verlängert die Anmeldung nur, wenn noch dieselbe Person angemeldet ist. Ein Ping, der sich mit
 * dem Abmelden überschneidet, meldet sie sonst wieder an.
 */
export async function extendKioskMember(deviceId: string, memberId: string) {
	const rows = await db
		.update(devices)
		.set({ activeMemberExpiresAt: new Date(Date.now() + KIOSK_MEMBER_TTL_MS) })
		.where(
			and(
				eq(devices.id, deviceId),
				eq(devices.activeMemberId, memberId),
				gt(devices.activeMemberExpiresAt, new Date())
			)
		)
		.returning({ id: devices.id });
	return rows.length > 0;
}

export async function findPendingPairing(secretToken: string) {
	const [row] = await db
		.select()
		.from(devicePairings)
		.where(
			and(
				eq(devicePairings.secretHash, hashToken(secretToken)),
				gt(devicePairings.expiresAt, new Date())
			)
		);
	return row ?? null;
}

// ---------------------------------------------------------------------------
// Zugriffsschutz – in JEDER load-Funktion und JEDER Action aufrufen,
// denn Layout-Loads schützen Form-Actions nicht.
// ---------------------------------------------------------------------------

export function requireUser(event: RequestEvent): { user: User; session: Session } {
	const { user, session } = event.locals;
	if (!user || !session) {
		const target = event.url.pathname + event.url.search;
		redirect(303, `/login?redirectTo=${encodeURIComponent(target)}`);
	}
	return { user, session };
}

export function requireServerAdmin(event: RequestEvent) {
	const auth = requireUser(event);
	if (!auth.user.isServerAdmin) error(403, 'Nur für Server-Administratoren.');
	return auth;
}

/** Angemeldeter Erwachsener mit aktiver Familie. */
export function requireFamilyMember(event: RequestEvent) {
	const auth = requireUser(event);
	const { family, member } = event.locals;
	if (!family || !member) redirect(303, '/app/no-family');
	return { ...auth, family, member };
}

/**
 * Elternaktion am Tablet: angemeldetes Elternteil, aber nicht nur am Gesicht erkannt.
 * Liefert null, wenn es nicht reicht (Grund in `FACE_ONLY_TEXT` bzw. „Nur Eltern“).
 */
export function kioskParent(device: Device, member: Member | null): Member | null {
	return member && parentMayAct(member, device.activeMemberVia) ? member : null;
}

export function requireParent(event: RequestEvent) {
	const ctx = requireFamilyMember(event);
	if (ctx.member.role !== 'parent') error(403, 'Nur für Eltern.');
	return ctx;
}

export function requireDevice(event: RequestEvent): { device: Device; family: Family } {
	const { device, deviceFamily } = event.locals;
	if (!device || !deviceFamily) redirect(303, '/kiosk/pair');
	return { device, family: deviceFamily };
}
