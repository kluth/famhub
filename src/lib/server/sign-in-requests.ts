/**
 * Am Tablet anmelden, ohne es anzufassen oder erkannt zu werden (krank, heiser, Maske,
 * Verkleidung): Das Tablet fragt, die Person bestätigt auf dem eigenen Handy. Nur für
 * Erwachsene mit Konto – das Handy ist angemeldet, das ersetzt die PIN.
 */
import { and, eq, gt, isNull, lt, or } from 'drizzle-orm';
import { db } from './db/index.js';
import { devices, members, signInRequests } from './db/schema.js';
import { setKioskMember } from './auth.js';
import { sendToUsers } from './push/index.js';
import { publish } from './events.js';

/** So lange gilt eine Anfrage */
export const SIGN_IN_TTL_MS = 2 * 60 * 1000;

export type SignInStatus = 'waiting' | 'approved' | 'declined' | 'expired';

export class SignInError extends Error {}

/** Anfrage vom Tablet; schickt eine Mitteilung an die Handys der Person. */
export async function askSignIn(
	device: { id: string; familyId: string; name: string },
	memberId: string,
	now = new Date()
): Promise<{ id: string; sent: number }> {
	const [member] = await db
		.select({ id: members.id, userId: members.userId, displayName: members.displayName })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, device.familyId)));
	if (!member) throw new SignInError('Profil nicht gefunden.');
	if (!member.userId) {
		throw new SignInError(`${member.displayName} hat kein eigenes Konto zum Bestätigen.`);
	}
	// Höchstens eine offene Anfrage je Tablet
	await db
		.update(signInRequests)
		.set({ declinedAt: now })
		.where(
			and(
				eq(signInRequests.deviceId, device.id),
				isNull(signInRequests.approvedAt),
				isNull(signInRequests.declinedAt)
			)
		);
	const [row] = await db
		.insert(signInRequests)
		.values({
			familyId: device.familyId,
			deviceId: device.id,
			memberId: member.id,
			expiresAt: new Date(now.getTime() + SIGN_IN_TTL_MS)
		})
		.returning({ id: signInRequests.id });
	const sent = await sendToUsers([member.userId], {
		title: `Am Tablet „${device.name}“ anmelden?`,
		body: 'Tippe hier, wenn du das gerade selbst bist.',
		url: `/app/bestaetigen/${row.id}`,
		tag: `sign-in-${device.id}`
	});
	return { id: row.id, sent };
}

/** Stand einer Anfrage (für das Tablet, nur die eigene) */
export async function signInStatus(
	deviceId: string,
	id: string,
	now = new Date()
): Promise<SignInStatus | null> {
	const [row] = await db
		.select()
		.from(signInRequests)
		.where(and(eq(signInRequests.id, id), eq(signInRequests.deviceId, deviceId)));
	if (!row) return null;
	if (row.approvedAt) return 'approved';
	if (row.declinedAt) return 'declined';
	return row.expiresAt <= now ? 'expired' : 'waiting';
}

/** Anfrage für die Bestätigungsseite – nur die angefragte Person sieht sie */
export async function signInForMember(id: string, memberId: string) {
	const [row] = await db
		.select({
			id: signInRequests.id,
			deviceName: devices.name,
			expiresAt: signInRequests.expiresAt,
			approvedAt: signInRequests.approvedAt,
			declinedAt: signInRequests.declinedAt
		})
		.from(signInRequests)
		.innerJoin(devices, eq(devices.id, signInRequests.deviceId))
		.where(and(eq(signInRequests.id, id), eq(signInRequests.memberId, memberId)));
	return row ?? null;
}

/** Ja oder Nein vom Handy. false, wenn die Anfrage nicht mehr offen ist. */
export async function answerSignIn(
	id: string,
	memberId: string,
	approve: boolean,
	now = new Date()
): Promise<boolean> {
	const [row] = await db
		.update(signInRequests)
		.set(approve ? { approvedAt: now } : { declinedAt: now })
		.where(
			and(
				eq(signInRequests.id, id),
				eq(signInRequests.memberId, memberId),
				isNull(signInRequests.approvedAt),
				isNull(signInRequests.declinedAt),
				gt(signInRequests.expiresAt, now)
			)
		)
		.returning({ deviceId: signInRequests.deviceId, familyId: signInRequests.familyId });
	if (!row) return false;
	if (approve) {
		await setKioskMember(row.deviceId, memberId, 'phone');
		publish(row.familyId, 'family');
	}
	return true;
}

/** Erledigte und abgelaufene Anfragen nach einem Tag löschen */
export async function pruneSignInRequests(now = new Date()) {
	const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
	await db
		.delete(signInRequests)
		.where(or(lt(signInRequests.expiresAt, cutoff), lt(signInRequests.createdAt, cutoff)));
}
