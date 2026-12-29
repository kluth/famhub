/**
 * Fortschritt der Kinder (P12): Serien mit Joker, Zwischen-Abzeichen und der wöchentliche
 * Motivationstrend für die Eltern.
 */
import { and, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	choreCompletions,
	chores,
	families,
	memberBadges,
	members,
	noticeLog,
	pointsLedger,
	type Family
} from './db/schema.js';
import { listAbsences } from './escort.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import { absentOn } from '#lib/escort.js';
import { addDays, isoWeekday, occursOn, weekStart } from '#lib/chores/schedule.js';
import {
	POINT_BADGES,
	STREAK_BADGES,
	badgeByKey,
	motivationTrend,
	nextBadge,
	reachedBadges,
	streakWithJokers,
	trendText,
	type DayStatus
} from '#lib/motivation/progress.js';
import { hourIn } from '#lib/time.js';

/** So weit zurück zählt die Serie (danach wäre sie ohnehin ein Abzeichen wert) */
const HISTORY_DAYS = 120;
const TREND_HOUR = 18;

type Fam = Pick<Family, 'id' | 'timezone'>;

/**
 * Tag für Tag: hat das Kind alle täglichen Aufgaben geschafft, die ihm gehörten? Tage ohne
 * eigene Aufgaben und Tage, an denen es fehlte (krank, verreist), zählen nicht.
 */
async function dayStatuses(family: Fam, memberIds: string[]) {
	const today = todayFor(family);
	const from = addDays(today, -(HISTORY_DAYS - 1));
	const [list, done, away] = await Promise.all([
		db
			.select()
			.from(chores)
			.where(and(eq(chores.familyId, family.id), isNull(chores.archivedAt))),
		db
			.select({
				choreId: choreCompletions.choreId,
				memberId: choreCompletions.memberId,
				doneOn: choreCompletions.doneOn
			})
			.from(choreCompletions)
			.where(and(eq(choreCompletions.familyId, family.id), gte(choreCompletions.doneOn, from))),
		listAbsences(family.id, from, today)
	]);
	// Nur tägliche Aufgaben „jeder für sich“ – die eindeutig dem Kind gehören
	const daily = list.filter(
		(c) => c.assignment === 'each' && (c.recurrence === 'daily' || c.recurrence === 'weekdays')
	);
	const doneKeys = new Set(done.map((x) => `${x.choreId}|${x.memberId}|${x.doneOn}`));
	const day = new Intl.DateTimeFormat('sv-SE', { timeZone: family.timezone });
	const out = new Map<string, DayStatus[]>();
	for (const id of memberIds) {
		const mine = daily
			.filter((c) => c.assigneeIds.includes(id))
			.map((c) => ({ ...c, since: day.format(c.createdAt) }));
		const days: DayStatus[] = [];
		for (let d = from; d <= today; d = addDays(d, 1)) {
			const due = mine.filter((c) => c.since <= d && occursOn(c, d));
			if (due.length === 0 || absentOn(away, d).has(id)) {
				days.push('free');
				continue;
			}
			const all = due.every((c) => doneKeys.has(`${c.id}|${id}|${d}`));
			days.push(all ? 'done' : 'missed');
		}
		out.set(id, days);
	}
	return out;
}

/** Verdiente Punkte (ohne Einlösen und Korrekturen der Eltern) */
async function earnedPoints(familyId: string, memberIds: string[]) {
	if (!memberIds.length) return new Map<string, number>();
	const rows = await db
		.select({
			memberId: pointsLedger.memberId,
			total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int`
		})
		.from(pointsLedger)
		.where(
			and(
				eq(pointsLedger.familyId, familyId),
				inArray(pointsLedger.memberId, memberIds),
				inArray(pointsLedger.kind, ['chore', 'bonus', 'undo'])
			)
		)
		.groupBy(pointsLedger.memberId);
	return new Map(rows.map((r) => [r.memberId, Math.max(r.total, 0)]));
}

/** Serie, Joker, Abzeichen und nächstes Ziel je Kind */
export async function childProgress(family: Fam) {
	const kids = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.familyId, family.id), eq(members.role, 'child')));
	const ids = kids.map((k) => k.id);
	if (!ids.length) return [];
	const [statuses, earned, badges] = await Promise.all([
		dayStatuses(family, ids),
		earnedPoints(family.id, ids),
		db
			.select()
			.from(memberBadges)
			.where(and(eq(memberBadges.familyId, family.id), inArray(memberBadges.memberId, ids)))
	]);
	return ids.map((id) => {
		const s = streakWithJokers(statuses.get(id) ?? []);
		const points = earned.get(id) ?? 0;
		return {
			memberId: id,
			streak: s.streak,
			jokers: s.jokers,
			earned: points,
			next: nextBadge(points),
			badges: badges
				.filter((b) => b.memberId === id)
				.sort((a, b) => a.earnedOn.localeCompare(b.earnedOn))
				.map((b) => ({ ...badgeByKey(b.key), key: b.key, earnedOn: b.earnedOn }))
				.filter((b) => !!b.label)
		};
	});
}

/**
 * Neue Abzeichen vergeben (nach Erledigen oder Nachsehen). Gibt das schönste neue zurück –
 * das Tablet feiert es einmal.
 */
export async function awardBadges(family: Fam, memberId: string) {
	const [kid] = await db
		.select({ role: members.role, name: members.displayName })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, family.id)));
	if (kid?.role !== 'child') return null;
	const [statuses, earned] = await Promise.all([
		dayStatuses(family, [memberId]),
		earnedPoints(family.id, [memberId])
	]);
	const { streak } = streakWithJokers(statuses.get(memberId) ?? []);
	const reached = reachedBadges(earned.get(memberId) ?? 0, streak);
	if (!reached.length) return null;
	const today = todayFor(family);
	const fresh = await db
		.insert(memberBadges)
		.values(reached.map((key) => ({ familyId: family.id, memberId, key, earnedOn: today })))
		.onConflictDoNothing()
		.returning({ key: memberBadges.key });
	if (!fresh.length) return null;
	// Das höchste neue zuerst (Reihenfolge der Listen)
	const order = [...STREAK_BADGES, ...POINT_BADGES].map((b) => b.key).reverse();
	const best = fresh.map((f) => f.key).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
	const badge = badgeByKey(best);
	if (!badge) return null;
	publish(family.id, 'chores');
	notify(
		{ familyId: family.id, memberIds: [memberId] },
		{
			kind: 'chores',
			title: `${badge.icon} Neues Abzeichen!`,
			body: `${badge.label} – stark, ${kid.name}!`,
			url: '/app/chores',
			tag: `badge-${memberId}-${best}`
		}
	);
	return badge;
}

/** Erledigte Aufgaben je Kind und Woche (diese und die vier davor) */
async function weeklyCounts(family: Fam, ids: string[], today: string) {
	const monday = weekStart(today);
	const from = addDays(monday, -28);
	const rows = await db
		.select({ memberId: choreCompletions.memberId, doneOn: choreCompletions.doneOn })
		.from(choreCompletions)
		.where(
			and(
				eq(choreCompletions.familyId, family.id),
				inArray(choreCompletions.memberId, ids),
				gte(choreCompletions.doneOn, from)
			)
		);
	return ids.map((id) => {
		const mine = rows.filter((r) => r.memberId === id);
		const week = (start: string) =>
			mine.filter((r) => r.doneOn >= start && r.doneOn < addDays(start, 7)).length;
		return {
			memberId: id,
			thisWeek: week(monday),
			previous: [1, 2, 3, 4].map((n) => week(addDays(monday, -7 * n)))
		};
	});
}

/** Motivationstrend je Kind (für die Eltern-Ansicht) */
export async function trends(family: Fam) {
	const kids = await db
		.select({ id: members.id, name: members.displayName })
		.from(members)
		.where(and(eq(members.familyId, family.id), eq(members.role, 'child')));
	if (!kids.length) return [];
	const counts = await weeklyCounts(
		family,
		kids.map((k) => k.id),
		todayFor(family)
	);
	return counts.map((c) => {
		const trend = motivationTrend(c.thisWeek, c.previous);
		return { memberId: c.memberId, thisWeek: c.thisWeek, trend };
	});
}

/** Sonntagabend: auffällige Trends gehen einmal als Mitteilung an die Eltern */
export async function sendMotivationTrends(now = new Date()) {
	const list = await db.select().from(families).where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		const today = todayFor(family, now);
		if (isoWeekday(today) !== 7 || hourIn(now, family.timezone) < TREND_HOUR) continue;
		const kids = await db
			.select({ id: members.id, name: members.displayName })
			.from(members)
			.where(and(eq(members.familyId, family.id), eq(members.role, 'child')));
		if (!kids.length) continue;
		const counts = await weeklyCounts(
			family,
			kids.map((k) => k.id),
			today
		);
		const lines = counts
			.map((c) =>
				trendText(
					kids.find((k) => k.id === c.memberId)?.name ?? '',
					c.thisWeek,
					motivationTrend(c.thisWeek, c.previous)
				)
			)
			.filter((t): t is string => !!t);
		if (!lines.length) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `trend:${today}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'chores',
				title: '📈 Motivation diese Woche',
				body: lines.join(' '),
				url: '/app/chores#fortschritt',
				tag: `trend-${today}`
			}
		);
		sent++;
	}
	return sent;
}
