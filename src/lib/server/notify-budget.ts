/**
 * Meldungs-Budget beim Versand (P14): entscheidet je Empfänger zwischen laut, ohne Ton und
 * „für später sammeln“, und schickt nach der Ruhezeit eine Zusammenfassung.
 */
import { eq, inArray } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, heldNotices, members } from './db/schema.js';
import {
	decide,
	digest,
	inQuietHours,
	type BudgetPrefs,
	type Decision
} from '#lib/notify-budget.js';
import { holidayName } from '#lib/holidays.js';
import { localDate, localTime } from '#lib/time.js';

const HOUR = 60 * 60_000;
/** Laute Meldungen der letzten Stunde je Mitglied (im Speicher; ein Neustart setzt zurück) */
const loud = new Map<string, number[]>();

export function loudLastHour(memberId: string, now = Date.now()): number {
	const recent = (loud.get(memberId) ?? []).filter((t) => now - t < HOUR);
	loud.set(memberId, recent);
	return recent.length;
}

export function noteLoud(memberId: string, now = Date.now()) {
	loudLastHour(memberId, now);
	loud.get(memberId)!.push(now);
}

/** Nur für Tests */
export function resetLoud() {
	loud.clear();
}

function prefsOf(m: typeof members.$inferSelect): BudgetPrefs {
	return {
		quietFrom: m.notifyQuietFrom,
		quietTo: m.notifyQuietTo,
		loudPerHour: m.notifyLoudPerHour,
		quietHolidays: m.notifyQuietHolidays
	};
}

/**
 * Für jede Empfängerzeile: senden, ohne Ton oder sammeln. Gesammeltes wird gleich gespeichert.
 */
export async function applyBudget(
	familyId: string,
	rows: { userId: string; memberId: string }[],
	notice: { title: string; url: string; kind: string; silent?: boolean },
	now = new Date()
): Promise<Map<string, Decision>> {
	const result = new Map<string, Decision>();
	if (rows.length === 0) return result;
	const [family] = await db
		.select({ timezone: families.timezone, state: families.state })
		.from(families)
		.where(eq(families.id, familyId));
	const list = await db
		.select()
		.from(members)
		.where(
			inArray(
				members.id,
				rows.map((r) => r.memberId)
			)
		);
	const tz = family?.timezone ?? 'Europe/Berlin';
	const time = localTime(now, tz);
	const holiday = !!holidayName(localDate(now, tz), family?.state ?? null);
	const held: (typeof heldNotices.$inferInsert)[] = [];
	for (const row of rows) {
		const m = list.find((x) => x.id === row.memberId);
		const decision = m
			? decide({
					time,
					prefs: prefsOf(m),
					kind: notice.kind,
					holiday,
					loudLastHour: loudLastHour(row.memberId, now.getTime()),
					silent: notice.silent
				})
			: 'send';
		result.set(row.memberId, decision);
		if (decision === 'hold')
			held.push({
				familyId,
				memberId: row.memberId,
				userId: row.userId,
				title: notice.title.slice(0, 200),
				url: notice.url
			});
	}
	if (held.length) await db.insert(heldNotices).values(held);
	return result;
}

/**
 * Jede Minute: Wessen Ruhezeit ist vorbei? Dann eine Zusammenfassung statt vieler Meldungen.
 * `send` schickt an ein Konto und gibt die Zahl der Zustellungen zurück.
 */
export async function releaseHeldNotices(
	send: (
		userId: string,
		n: { title: string; body: string; url: string; tag: string }
	) => Promise<number>,
	now = new Date(),
	onlyMemberId?: string
): Promise<number> {
	const rows = await db
		.select({
			id: heldNotices.id,
			memberId: heldNotices.memberId,
			userId: heldNotices.userId,
			title: heldNotices.title,
			url: heldNotices.url,
			createdAt: heldNotices.createdAt,
			from: members.notifyQuietFrom,
			to: members.notifyQuietTo,
			timezone: families.timezone
		})
		.from(heldNotices)
		.innerJoin(members, eq(members.id, heldNotices.memberId))
		.innerJoin(families, eq(families.id, heldNotices.familyId))
		.where(onlyMemberId ? eq(heldNotices.memberId, onlyMemberId) : undefined)
		.orderBy(heldNotices.createdAt);
	const byMember = new Map<string, typeof rows>();
	for (const r of rows) byMember.set(r.memberId, [...(byMember.get(r.memberId) ?? []), r]);
	let released = 0;
	for (const [, items] of byMember) {
		const first = items[0];
		if (inQuietHours(localTime(now, first.timezone), first.from, first.to)) continue;
		const titles = [...new Set(items.map((i) => i.title))];
		const urls = new Set(items.map((i) => i.url));
		await send(first.userId, {
			...digest(titles),
			url: urls.size === 1 ? first.url : '/app',
			tag: 'ruhezeit'
		});
		await db.delete(heldNotices).where(
			inArray(
				heldNotices.id,
				items.map((i) => i.id)
			)
		);
		released += 1;
	}
	return released;
}

/** Wie viele Meldungen warten auf das Ende der Ruhezeit? */
export async function heldCount(memberId: string): Promise<number> {
	const rows = await db
		.select({ id: heldNotices.id })
		.from(heldNotices)
		.where(eq(heldNotices.memberId, memberId));
	return rows.length;
}
