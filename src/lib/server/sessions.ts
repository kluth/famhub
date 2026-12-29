import { and, desc, eq, gt, ne } from 'drizzle-orm';
import { db } from './db/index.js';
import { members, pushSubscriptions, sessions, type Family, type Member } from './db/schema.js';
import { logChange } from './changes.js';
import { publish } from './events.js';

/**
 * „Wo bin ich angemeldet?“ und „Handy verloren“ (P14): Anmeldungen einzeln beenden – selbst
 * oder, wenn das Handy weg ist, durch ein Elternteil.
 */

export type SessionRow = {
	id: string;
	label: string;
	createdAt: Date;
	lastSeenAt: Date | null;
	current: boolean;
};

export async function listOwnSessions(
	userId: string,
	currentId: string | null,
	now = new Date()
): Promise<SessionRow[]> {
	const rows = await db
		.select({
			id: sessions.id,
			label: sessions.label,
			createdAt: sessions.createdAt,
			lastSeenAt: sessions.lastSeenAt
		})
		.from(sessions)
		.where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, now)))
		.orderBy(desc(sessions.lastSeenAt), desc(sessions.createdAt));
	return rows
		.map((r) => ({ ...r, current: r.id === currentId }))
		.sort((a, b) => Number(b.current) - Number(a.current));
}

/** Eine eigene Anmeldung beenden (nicht die, mit der man gerade da ist) */
export async function endOwnSession(userId: string, sessionId: string, currentId: string) {
	if (sessionId === currentId) return 0;
	const gone = await db
		.delete(sessions)
		.where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
		.returning({ id: sessions.id });
	return gone.length;
}

/** Überall sonst abmelden */
export async function endOtherSessions(userId: string, currentId: string) {
	const gone = await db
		.delete(sessions)
		.where(and(eq(sessions.userId, userId), ne(sessions.id, currentId)))
		.returning({ id: sessions.id });
	return gone.length;
}

/** Wie viele Anmeldungen und Push-Geräte hat ein Familienmitglied? */
export async function accessCounts(member: Pick<Member, 'userId'>, now = new Date()) {
	if (!member.userId) return { sessions: 0, push: 0 };
	const [s, p] = await Promise.all([
		db
			.select({ id: sessions.id })
			.from(sessions)
			.where(and(eq(sessions.userId, member.userId), gt(sessions.expiresAt, now))),
		db
			.select({ id: pushSubscriptions.id })
			.from(pushSubscriptions)
			.where(eq(pushSubscriptions.userId, member.userId))
	]);
	return { sessions: s.length, push: p.length };
}

/**
 * Handy verloren: alle Anmeldungen und Push-Geräte einer Person beenden. Das Konto bleibt;
 * mit Passwort (oder neuem QR-Code) geht es auf dem neuen Handy weiter.
 */
export async function lockOutMember(
	family: Pick<Family, 'id'>,
	by: Pick<Member, 'id' | 'role' | 'displayName'>,
	targetId: string
): Promise<{ sessions: number; push: number } | null> {
	const [target] = await db
		.select({ id: members.id, userId: members.userId, name: members.displayName })
		.from(members)
		.where(and(eq(members.id, targetId), eq(members.familyId, family.id)));
	if (!target?.userId || target.id === by.id) return null;
	const [s, p] = await Promise.all([
		db.delete(sessions).where(eq(sessions.userId, target.userId)).returning({ id: sessions.id }),
		db
			.delete(pushSubscriptions)
			.where(eq(pushSubscriptions.userId, target.userId))
			.returning({ id: pushSubscriptions.id })
	]);
	await logChange({
		familyId: family.id,
		member: by,
		channel: 'app',
		how: 'konto',
		kind: 'member.lockout',
		summary: `Handy verloren: ${target.name} überall abgemeldet`,
		undo: null
	});
	publish(family.id, 'members');
	return { sessions: s.length, push: p.length };
}
