import { eq } from 'drizzle-orm';
import { db } from './db';
import { members, type Member } from './db/schema';
import { verifySecret } from './crypto';
import { lockDurationMs } from './pin-policy';

export type PinCheck =
	| { ok: true }
	| { ok: false; reason: 'locked'; retryAt: Date }
	| { ok: false; reason: 'wrong' }
	| { ok: false; reason: 'no-pin' };

/** Prüft die PIN eines Mitglieds inkl. Sperrlogik und speichert Fehlversuche. */
export async function checkMemberPin(
	member: Member,
	pin: string,
	now = new Date()
): Promise<PinCheck> {
	if (!member.pinHash) return { ok: false, reason: 'no-pin' };
	if (member.pinLockedUntil && member.pinLockedUntil > now) {
		return { ok: false, reason: 'locked', retryAt: member.pinLockedUntil };
	}

	if (await verifySecret(member.pinHash, pin)) {
		if (member.pinFailedAttempts > 0 || member.pinLockedUntil) {
			await db
				.update(members)
				.set({ pinFailedAttempts: 0, pinLockedUntil: null })
				.where(eq(members.id, member.id));
		}
		return { ok: true };
	}

	const failed = member.pinFailedAttempts + 1;
	const lockMs = lockDurationMs(failed);
	const lockedUntil = lockMs > 0 ? new Date(now.getTime() + lockMs) : null;
	await db
		.update(members)
		.set({ pinFailedAttempts: failed, pinLockedUntil: lockedUntil })
		.where(eq(members.id, member.id));
	return lockedUntil
		? { ok: false, reason: 'locked', retryAt: lockedUntil }
		: { ok: false, reason: 'wrong' };
}
