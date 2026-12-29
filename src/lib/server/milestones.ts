/** Meilensteine und Erfolge-Wand je Kind (AM-09) mit Monatsrückblick */
import { and, between, desc, eq, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { choreCompletions, memberBadges, members, milestones } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import { MILESTONE_ICONS, monthReview } from '#lib/milestones.js';
import { badgeByKey } from '#lib/motivation/progress.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_MILESTONES = 500;

type Who = { id: string; role: string };

export async function listMilestones(familyId: string, memberId: string) {
	if (!UUID.test(memberId)) return [];
	return db
		.select()
		.from(milestones)
		.where(and(eq(milestones.familyId, familyId), eq(milestones.memberId, memberId)))
		.orderBy(desc(milestones.day), desc(milestones.createdAt));
}

/** Kinder tragen nur für sich selbst ein, Eltern für alle */
async function target(familyId: string, by: Who, memberId: string) {
	if (!UUID.test(memberId)) throw new FormError('Bitte ein Kind wählen.', 'memberId');
	if (by.role !== 'parent' && by.id !== memberId) throw new FormError('Nur für dich selbst.');
	const [m] = await db
		.select({ id: members.id, role: members.role })
		.from(members)
		.where(and(eq(members.familyId, familyId), eq(members.id, memberId)));
	if (!m || m.role === 'guest') throw new FormError('Diese Person gibt es nicht.', 'memberId');
	return m.id;
}

export async function addMilestone(familyId: string, by: Who, form: FormData, today: string) {
	const memberId = await target(familyId, by, raw(form, 'memberId'));
	const title = str(form, 'title', { label: 'Was ist geschafft?', max: 80 });
	const day = raw(form, 'day') || today;
	if (!DATE.test(day) || day > today) throw new FormError('Bitte ein Datum bis heute.', 'day');
	const iconRaw = raw(form, 'icon');
	const icon = (MILESTONE_ICONS as readonly string[]).includes(iconRaw) ? iconRaw : '⭐';
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(milestones)
		.where(eq(milestones.memberId, memberId));
	if (n >= MAX_MILESTONES) throw new FormError('Die Wand ist voll – bitte erst etwas löschen.');
	await db.insert(milestones).values({ familyId, memberId, day, title, icon, createdBy: by.id });
	publish(familyId, 'family');
}

export async function removeMilestone(familyId: string, by: Who, id: string) {
	if (!UUID.test(id)) return;
	const [m] = await db
		.select()
		.from(milestones)
		.where(and(eq(milestones.id, id), eq(milestones.familyId, familyId)));
	if (!m) return;
	if (by.role !== 'parent' && m.createdBy !== by.id)
		throw new FormError('Das dürfen nur Eltern löschen.');
	await db.delete(milestones).where(eq(milestones.id, m.id));
	publish(familyId, 'family');
}

/** Rohdaten für den Monatsrückblick (month = YYYY-MM) */
export async function monthFacts(
	familyId: string,
	member: { id: string; displayName: string },
	month: string
) {
	const from = `${month}-01`;
	const to = `${month}-31`;
	const [done, badges, stones] = await Promise.all([
		db
			.select({
				n: sql<number>`count(*)::int`,
				p: sql<number>`coalesce(sum(${choreCompletions.points}), 0)::int`
			})
			.from(choreCompletions)
			.where(
				and(
					eq(choreCompletions.familyId, familyId),
					eq(choreCompletions.memberId, member.id),
					eq(choreCompletions.status, 'ok'),
					between(choreCompletions.doneOn, from, to)
				)
			),
		db
			.select({ key: memberBadges.key })
			.from(memberBadges)
			.where(
				and(
					eq(memberBadges.familyId, familyId),
					eq(memberBadges.memberId, member.id),
					between(memberBadges.earnedOn, from, to)
				)
			),
		db
			.select({ title: milestones.title })
			.from(milestones)
			.where(
				and(
					eq(milestones.familyId, familyId),
					eq(milestones.memberId, member.id),
					between(milestones.day, from, to)
				)
			)
			.orderBy(milestones.day)
	]);
	const facts = {
		name: member.displayName,
		month,
		chores: done[0]?.n ?? 0,
		points: done[0]?.p ?? 0,
		badges: badges.map((b) => badgeByKey(b.key)?.label ?? b.key),
		milestones: stones.map((s) => s.title)
	};
	return { ...facts, text: monthReview(facts) };
}
