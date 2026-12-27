/** Push-Quote: wie viele Mitteilungen je Art kamen und wie viele davon geöffnet wurden */
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { pushStats } from '../db/schema.js';
import type { Notice } from '../notify.js';
import { NOTICE_KINDS } from '#lib/push-stats.js';

const month = (now = new Date()) => now.toISOString().slice(0, 7);

export async function countSent(memberIds: string[], kind: Notice['kind'], now = new Date()) {
	for (const memberId of new Set(memberIds)) {
		await db
			.insert(pushStats)
			.values({ memberId, kind, month: month(now), sent: 1 })
			.onConflictDoUpdate({
				target: [pushStats.memberId, pushStats.kind, pushStats.month],
				set: { sent: sql`${pushStats.sent} + 1` }
			});
	}
}

export async function countOpened(memberId: string, kind: string, now = new Date()) {
	if (!(NOTICE_KINDS as readonly string[]).includes(kind)) return;
	await db
		.insert(pushStats)
		.values({ memberId, kind, month: month(now), opened: 1 })
		.onConflictDoUpdate({
			target: [pushStats.memberId, pushStats.kind, pushStats.month],
			set: { opened: sql`${pushStats.opened} + 1` }
		});
}

/** Summen der letzten drei Monate je Art */
export async function statsFor(memberId: string, now = new Date()) {
	const from = new Date(now);
	from.setUTCMonth(from.getUTCMonth() - 2);
	return db
		.select({
			kind: pushStats.kind,
			sent: sql<number>`sum(${pushStats.sent})::int`,
			opened: sql<number>`sum(${pushStats.opened})::int`
		})
		.from(pushStats)
		.where(and(eq(pushStats.memberId, memberId), gte(pushStats.month, month(from))))
		.groupBy(pushStats.kind)
		.orderBy(desc(sql`sum(${pushStats.sent})`));
}
