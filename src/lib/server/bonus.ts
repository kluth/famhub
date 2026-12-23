/**
 * Punkte außerhalb der Aufgaben: fürs Bringen und Abholen und für die fertige Abendroutine.
 * Jede Gutschrift steht einmal in bonus_credits – doppeltes Abhaken oder zwei Server-Läufe
 * gleichzeitig geben keine Punkte doppelt.
 */
import { eq, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { bonusCredits, families, members, pointsLedger } from './db/schema.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import { schoolHolidaysFor } from './holidays.js';
import { freeChildren, holidayFreeMap, listEscortChanges, listEscortPlan } from './escort.js';
import { checkJar } from './jar.js';
import { addDays } from '#lib/chores/schedule.js';
import { escortDay, escortReason, escortsDone, isEscortKind } from '#lib/escort.js';
import { localTime } from '#lib/time.js';

export type Bonus = {
	familyId: string;
	/** Eindeutig je Tag, z. B. evening:<Kind> */
	key: string;
	day: string;
	memberId: string;
	points: number;
	reason: string;
};

/** true: gerade gutgeschrieben; false: gab es schon (oder 0 Punkte) */
export async function creditBonus(bonus: Bonus): Promise<boolean> {
	if (bonus.points <= 0) return false;
	const credited = await db.transaction(async (tx) => {
		const [row] = await tx
			.insert(bonusCredits)
			.values({
				familyId: bonus.familyId,
				key: bonus.key,
				day: bonus.day,
				memberId: bonus.memberId,
				points: bonus.points
			})
			.onConflictDoNothing()
			.returning({ id: bonusCredits.id });
		if (!row) return false;
		await tx.insert(pointsLedger).values({
			familyId: bonus.familyId,
			memberId: bonus.memberId,
			delta: bonus.points,
			kind: 'bonus',
			reason: bonus.reason
		});
		return true;
	});
	if (credited) {
		await checkJar(bonus.familyId);
		publish(bonus.familyId, 'chores');
	}
	return credited;
}

/** Bringen/Abholen von heute (soweit vorbei) und gestern gutschreiben */
export async function creditEscortsFor(
	family: { id: string; timezone: string; state: string | null; escortPoints: number },
	now = new Date()
) {
	if (family.escortPoints <= 0) return 0;
	const today = todayFor(family, now);
	const yesterday = addDays(today, -1);
	const [plan, changes, people] = await Promise.all([
		listEscortPlan(family.id),
		listEscortChanges(family.id, yesterday, today),
		db
			.select({ id: members.id, displayName: members.displayName, role: members.role })
			.from(members)
			.where(eq(members.familyId, family.id))
	]);
	if (!plan.length && !changes.length) return 0;
	const childIds = people.filter((p) => p.role === 'child').map((p) => p.id);
	const [school, holidayFree] = await Promise.all([
		schoolHolidaysFor(family.state),
		holidayFreeMap(family.id)
	]);
	const entries = [yesterday, today].flatMap((day) =>
		escortDay(
			childIds,
			plan,
			changes,
			day,
			freeChildren(day, family.state, school, holidayFree, childIds)
		)
	);
	const names = new Map(people.map((p) => [p.id, p.displayName]));
	let credited = 0;
	for (const e of escortsDone(entries, today, localTime(now, family.timezone))) {
		if (!e.escortId || !isEscortKind(e.kind)) continue;
		const ok = await creditBonus({
			familyId: family.id,
			key: `escort:${e.memberId}:${e.kind}`,
			day: e.day,
			memberId: e.escortId,
			points: family.escortPoints,
			reason: escortReason(names.get(e.memberId) ?? 'Kind', e.kind)
		});
		if (ok) credited++;
	}
	return credited;
}

let running = false;

/** Im Hintergrund für alle Familien */
export async function creditEscorts(now = new Date()) {
	if (running) return 0;
	running = true;
	try {
		const list = await db
			.select({
				id: families.id,
				timezone: families.timezone,
				state: families.state,
				escortPoints: families.escortPoints
			})
			.from(families)
			.where(isNull(families.disabledAt));
		let total = 0;
		for (const family of list) total += await creditEscortsFor(family, now);
		return total;
	} finally {
		running = false;
	}
}
