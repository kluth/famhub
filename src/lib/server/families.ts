import { and, asc, eq, gt, isNull, ne, or } from 'drizzle-orm';
import { db } from './db';
import { families, invites, members, users, type Invite, type User } from './db/schema';
import { generateToken, hashSecret, hashToken } from './crypto';
import { suggestProfile } from '#lib/profile.js';
import { publish } from './events.js';

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function createInvite(opts: {
	kind: Invite['kind'];
	familyId: string | null;
	createdByUserId: string;
	label?: string | null;
}) {
	const token = generateToken();
	const [invite] = await db
		.insert(invites)
		.values({
			tokenHash: hashToken(token),
			kind: opts.kind,
			familyId: opts.familyId,
			createdByUserId: opts.createdByUserId,
			label: opts.label || null,
			expiresAt: new Date(Date.now() + INVITE_TTL_MS)
		})
		.returning();
	return { token, invite };
}

/** Gültige (unbenutzte, nicht abgelaufene) Einladung zu einem Token. */
export async function findValidInvite(token: string) {
	const [row] = await db
		.select({ invite: invites, familyName: families.name, familyDisabledAt: families.disabledAt })
		.from(invites)
		.leftJoin(families, eq(invites.familyId, families.id))
		.where(
			and(
				eq(invites.tokenHash, hashToken(token)),
				isNull(invites.usedAt),
				gt(invites.expiresAt, new Date())
			)
		);
	if (!row || row.familyDisabledAt) return null;
	return { invite: row.invite, familyName: row.familyName };
}

/** Markiert eine Einladung atomar als benutzt. Liefert false, wenn sie schon verbraucht war. */
async function consumeInvite(tx: Tx, inviteId: string, userId: string): Promise<boolean> {
	const updated = await tx
		.update(invites)
		.set({ usedAt: new Date(), usedByUserId: userId })
		.where(and(eq(invites.id, inviteId), isNull(invites.usedAt), gt(invites.expiresAt, new Date())))
		.returning({ id: invites.id });
	return updated.length === 1;
}

export async function createUser(
	input: {
		email: string;
		passwordHash: string;
		displayName: string;
		isServerAdmin?: boolean;
	},
	tx: Tx | typeof db = db
): Promise<User> {
	const [user] = await tx.insert(users).values(input).returning();
	return user;
}

export async function emailTaken(email: string): Promise<boolean> {
	const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
	return !!row;
}

export class InviteUsedError extends Error {}

/** Löst eine Einladung ein: legt ggf. das Konto an, dann Familie bzw. Mitgliedschaft. */
export async function redeemInvite(opts: {
	invite: Invite;
	familyName?: string;
	existingUser?: User;
	newUser?: { email: string; password: string; displayName: string };
}): Promise<{ user: User; familyId: string }> {
	const newPasswordHash = opts.newUser ? await hashSecret(opts.newUser.password) : null;

	const result = await db.transaction(async (tx) => {
		let user = opts.existingUser;
		if (!user) {
			if (!opts.newUser || !newPasswordHash) throw new Error('Kein Benutzer angegeben');
			user = await createUser(
				{
					email: opts.newUser.email,
					passwordHash: newPasswordHash,
					displayName: opts.newUser.displayName
				},
				tx
			);
		}

		if (!(await consumeInvite(tx, opts.invite.id, user.id))) throw new InviteUsedError();

		let familyId: string;
		if (opts.invite.kind === 'family') {
			const [family] = await tx
				.insert(families)
				.values({ name: opts.familyName || `Familie ${user.displayName}` })
				.returning();
			familyId = family.id;
		} else {
			if (!opts.invite.familyId) throw new Error('Einladung ohne Familie');
			familyId = opts.invite.familyId;
			const [existing] = await tx
				.select({ id: members.id })
				.from(members)
				.where(and(eq(members.familyId, familyId), eq(members.userId, user.id)));
			if (existing) return { user, familyId };
		}

		const existing = await tx
			.select({ avatar: members.avatar, color: members.color })
			.from(members)
			.where(eq(members.familyId, familyId));
		await tx.insert(members).values({
			familyId,
			userId: user.id,
			role: 'parent',
			displayName: user.displayName,
			...suggestProfile(existing)
		});
		return { user, familyId };
	});
	publish(result.familyId, 'members');
	return result;
}

export async function listFamilyMembers(familyId: string) {
	return db
		.select()
		.from(members)
		.where(and(eq(members.familyId, familyId), currentMember()))
		.orderBy(asc(members.role), asc(members.createdAt));
}

/** Gäste zählen nur bis zu ihrem Ablauf als Mitglied */
function currentMember() {
	return or(ne(members.role, 'guest'), gt(members.guestUntil, new Date()))!;
}

/** Mitglied einer bestimmten Familie laden – schützt vor Zugriffen über Familiengrenzen. */
export async function getFamilyMember(familyId: string, memberId: string) {
	if (!/^[0-9a-f-]{36}$/i.test(memberId)) return null;
	const [member] = await db
		.select()
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId), currentMember()));
	return member ?? null;
}
