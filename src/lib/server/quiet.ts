import { eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, members, type Family, type Member } from './db/schema.js';
import { publish } from './events.js';
import { sendToUsers } from './push/index.js';
import { RateLimiter } from './rate-limit.js';
import { QUIET_PINGS, quietActive, type QuietPing, type QuietState } from '#lib/quiet.js';
import { localTime } from '#lib/time.js';

/** Leise-/Call-Modus (P14): speichern, lesen und stille Nachrichten an die Person im Call */

export async function quietState(
	family: Pick<Family, 'id' | 'timezone'>,
	now = new Date()
): Promise<QuietState | null> {
	const [row] = await db
		.select({ quietUntil: families.quietUntil, quietMemberId: families.quietMemberId })
		.from(families)
		.where(eq(families.id, family.id));
	if (!row?.quietUntil || row.quietUntil.getTime() <= now.getTime()) return null;
	const name = row.quietMemberId
		? ((
				await db
					.select({ name: members.displayName })
					.from(members)
					.where(eq(members.id, row.quietMemberId))
			)[0]?.name ?? null)
		: null;
	return quietActive(row, now, family.timezone, () => name);
}

export async function startQuiet(familyId: string, memberId: string | null, until: Date) {
	await db
		.update(families)
		.set({ quietUntil: until, quietMemberId: memberId })
		.where(eq(families.id, familyId));
	publish(familyId, 'family');
}

export async function stopQuiet(familyId: string) {
	await db
		.update(families)
		.set({ quietUntil: null, quietMemberId: null })
		.where(eq(families.id, familyId));
	publish(familyId, 'family');
}

/** Höchstens eine stille Nachricht je Minute und Tablet – sonst wird es doch wieder laut */
const pings = new RateLimiter(1, 60_000);

/**
 * Stille Nachricht an die Person im Call (oder, ohne Person, an die Eltern). Gibt die Zahl
 * der erreichten Geräte zurück, oder null, wenn gerade schon eine unterwegs war.
 */
export async function sendQuietPing(
	family: Pick<Family, 'id' | 'timezone'>,
	key: string,
	from: Pick<Member, 'displayName'> | null,
	kind: QuietPing,
	now = new Date()
): Promise<number | null> {
	if (!pings.consume(`${family.id}:${key}`, now.getTime())) return null;
	const q = await quietState(family, now);
	const users = await adultUsers(family.id, q?.memberId ?? null);
	const p = QUIET_PINGS[kind];
	const who = from?.displayName ?? 'Jemand am Tablet';
	return sendToUsers(users, {
		title: `${p.icon} ${who} ${p.text}`,
		body: `Still vom Tablet geschickt, ${localTime(now, family.timezone)} Uhr.`,
		url: '/app',
		tag: `quiet-${family.id}`
	});
}

/**
 * „Mama, kannst du kommen?“ – leise aufs Handy statt laut durchs Haus (auch nachts). Ohne
 * genannte Person an alle Eltern.
 */
export async function callParent(
	family: Pick<Family, 'id' | 'timezone'>,
	key: string,
	from: Pick<Member, 'displayName'> | null,
	target: Pick<Member, 'id' | 'role' | 'userId'> | null,
	now = new Date()
): Promise<number | null> {
	if (!pings.consume(`${family.id}:call:${key}`, now.getTime())) return null;
	const users =
		target && target.role !== 'child' && target.userId
			? [target.userId]
			: await adultUsers(family.id, null);
	const who = from?.displayName ?? 'Jemand';
	return sendToUsers(users, {
		title: `🌙 ${who} ruft dich`,
		body: `Am Tablet, ${localTime(now, family.timezone)} Uhr. Bitte kurz kommen.`,
		url: '/app',
		tag: `call-${family.id}`
	});
}

async function adultUsers(familyId: string, memberId: string | null): Promise<string[]> {
	const rows = await db
		.select({ id: members.id, role: members.role, userId: members.userId })
		.from(members)
		.where(eq(members.familyId, familyId));
	const chosen = memberId ? rows.filter((r) => r.id === memberId && r.userId) : [];
	const list = chosen.length ? chosen : rows.filter((r) => r.role === 'parent');
	return list.map((r) => r.userId).filter((u): u is string => !!u);
}
