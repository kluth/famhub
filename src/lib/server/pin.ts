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

/**
 * Prüft die PIN eines Mitglieds inkl. Sperrlogik.
 *
 * Jeder Versuch wird *vor* der (langsamen) Prüfung atomar gezählt, mit Zeilensperre.
 * So zählen auch gleichzeitig abgeschickte Versuche alle mit, und die Sperre greift,
 * bevor der nächste Versuch geprüft wird. Ein Treffer setzt den Zähler zurück.
 */
export async function checkMemberPin(
	member: Member,
	pin: string,
	now = new Date()
): Promise<PinCheck> {
	if (!member.pinHash) return { ok: false, reason: 'no-pin' };

	const attempt = await db.transaction(async (tx) => {
		const [row] = await tx
			.select({
				pinHash: members.pinHash,
				failed: members.pinFailedAttempts,
				lockedUntil: members.pinLockedUntil
			})
			.from(members)
			.where(eq(members.id, member.id))
			.for('update');
		if (!row?.pinHash) return { kind: 'no-pin' as const };
		if (row.lockedUntil && row.lockedUntil > now) {
			return { kind: 'locked' as const, retryAt: row.lockedUntil };
		}
		const failed = row.failed + 1;
		const lockMs = lockDurationMs(failed);
		const lockedUntil = lockMs > 0 ? new Date(now.getTime() + lockMs) : null;
		await tx
			.update(members)
			.set({ pinFailedAttempts: failed, pinLockedUntil: lockedUntil })
			.where(eq(members.id, member.id));
		return { kind: 'counted' as const, pinHash: row.pinHash, lockedUntil };
	});

	if (attempt.kind === 'no-pin') return { ok: false, reason: 'no-pin' };
	if (attempt.kind === 'locked') return { ok: false, reason: 'locked', retryAt: attempt.retryAt };

	if (await verifySecret(attempt.pinHash, pin)) {
		await db
			.update(members)
			.set({ pinFailedAttempts: 0, pinLockedUntil: null })
			.where(eq(members.id, member.id));
		return { ok: true };
	}
	return attempt.lockedUntil
		? { ok: false, reason: 'locked', retryAt: attempt.lockedUntil }
		: { ok: false, reason: 'wrong' };
}
