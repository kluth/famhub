/** Übe-Modus fürs Instrument (P21c) – Wochenziel, Notiz der Lehrkraft, Mikro taub beim Üben */
import { and, eq, gte, isNotNull, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { members, practiceLog, practicePlans, type Family } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import { todayFor } from './today.js';
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import {
	PRACTICE_NOTE_MAX,
	practicedMinutes,
	practicing,
	startText,
	stopText,
	weekText
} from '#lib/practice.js';

type Fam = Pick<Family, 'id' | 'timezone'>;
export const weekStart = (day: string) => addDays(day, 1 - isoWeekday(day));

export async function listPractice(familyId: string) {
	return db.select().from(practicePlans).where(eq(practicePlans.familyId, familyId));
}

/** Minuten je Kind in der laufenden Woche (ab Montag) */
export async function weekMinutes(family: Fam, now = new Date()): Promise<Map<string, number>> {
	const from = weekStart(todayFor(family, now));
	const rows = await db
		.select({
			memberId: practiceLog.memberId,
			total: sql<number>`sum(${practiceLog.minutes})::int`
		})
		.from(practiceLog)
		.where(and(eq(practiceLog.familyId, family.id), gte(practiceLog.day, from)))
		.groupBy(practiceLog.memberId);
	return new Map(rows.map((r) => [r.memberId, r.total]));
}

async function childOf(familyId: string, memberId: string) {
	const [child] = await db
		.select({ id: members.id, displayName: members.displayName, role: members.role })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	if (!child || child.role !== 'child') throw new FormError('Bitte ein Kind wählen.', 'memberId');
	return child;
}

/** Elternseite: Instrument, Übezeit, Wochenziel und Notiz der Lehrkraft */
export async function savePractice(familyId: string, form: FormData) {
	const child = await childOf(familyId, raw(form, 'memberId'));
	const instrument =
		str(form, 'instrument', { max: 40, optional: true, label: 'Instrument' }) || null;
	const num = (name: string, max: number, label: string) => {
		const v = raw(form, name).trim();
		if (!v) return null;
		const n = Number(v);
		if (!Number.isInteger(n) || n < 0 || n > max)
			throw new FormError(`${label}: bitte eine Zahl von 0 bis ${max}.`, name);
		return n;
	};
	const minutes = num('minutes', 120, 'Übezeit');
	const weeklyGoal = num('weeklyGoal', 1000, 'Wochenziel') ?? 0;
	const note =
		str(form, 'note', { max: PRACTICE_NOTE_MAX, optional: true, label: 'Notiz' }) || null;
	await db
		.insert(practicePlans)
		.values({ memberId: child.id, familyId, instrument, minutes, weeklyGoal, note })
		.onConflictDoUpdate({
			target: practicePlans.memberId,
			set: { instrument, minutes, weeklyGoal, note, updatedAt: new Date() }
		});
	return child;
}

/** Wer übt gerade? (für das taube Mikro) */
export async function practicingNow(familyId: string, now = new Date()) {
	const rows = await db
		.select()
		.from(practicePlans)
		.where(and(eq(practicePlans.familyId, familyId), isNotNull(practicePlans.startedAt)));
	return rows.filter((r) => practicing(r.startedAt, r.minutes, now));
}

export async function startPractice(family: Fam, memberId: string, now = new Date()) {
	const child = await childOf(family.id, memberId);
	const [plan] = await db
		.insert(practicePlans)
		.values({ memberId: child.id, familyId: family.id, startedAt: now })
		.onConflictDoUpdate({ target: practicePlans.memberId, set: { startedAt: now } })
		.returning();
	publish(family.id, 'morning');
	return {
		say: startText(child.displayName, plan.instrument, plan.minutes, plan.note),
		minutes: plan.minutes,
		instrument: plan.instrument
	};
}

/** Beendet die laufende Einheit (oder die eines Kindes) und schreibt die Minuten gut */
export async function stopPractice(family: Fam, memberId: string | null, now = new Date()) {
	const running = await practicingNow(family.id, now);
	const plan = memberId ? running.find((r) => r.memberId === memberId) : running[0];
	if (!plan?.startedAt) return null;
	const minutes = practicedMinutes(plan.startedAt, now);
	await db.insert(practiceLog).values({
		familyId: family.id,
		memberId: plan.memberId,
		day: todayFor(family, now),
		minutes
	});
	await db
		.update(practicePlans)
		.set({ startedAt: null })
		.where(eq(practicePlans.memberId, plan.memberId));
	publish(family.id, 'morning');
	const week = (await weekMinutes(family, now)).get(plan.memberId) ?? minutes;
	return { memberId: plan.memberId, say: stopText(minutes, week, plan.weeklyGoal) };
}

export async function practiceVoice(family: Fam, memberId: string, name: string) {
	const [plan] = await db.select().from(practicePlans).where(eq(practicePlans.memberId, memberId));
	const week = (await weekMinutes(family)).get(memberId) ?? 0;
	return weekText(name, week, plan?.weeklyGoal ?? 0);
}
