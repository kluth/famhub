/**
 * Kurzfristig früher Schluss (P21c): „Ben hat heute um halb zwölf aus“ → Abholen an dem Tag
 * zur neuen Zeit, offen. FamHub sagt, wer frei wäre, und fragt die Eltern.
 */
import { and, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { escortChanges, members, type Family } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { listShiftPlans } from './shifts.js';
import { eventsForDays } from './calendar.js';
import { KIOSK_VIEWER } from '#lib/calendar/filters.js';
import { addDays } from '#lib/chores/schedule.js';
import { busyAt } from '#lib/shifts.js';
import { localTime } from '#lib/time.js';
import { earlyText } from '#lib/escort.js';

/** Wer von den Eltern ist um `time` frei (keine Schicht, kein eigener Termin)? */
export async function freeParentsAt(
	family: Pick<Family, 'id' | 'timezone'>,
	day: string,
	time: string
): Promise<{ free: { id: string; displayName: string }[]; parents: number }> {
	const [parents, plans, events] = await Promise.all([
		db
			.select({ id: members.id, displayName: members.displayName })
			.from(members)
			.where(and(eq(members.familyId, family.id), eq(members.role, 'parent'))),
		listShiftPlans(family.id),
		eventsForDays(family, day, 1, KIOSK_VIEWER)
	]);
	const end = `${String(Math.min(23, Number(time.slice(0, 2)) + 1)).padStart(2, '0')}${time.slice(2)}`;
	const free = parents.filter((p) => {
		const plan = plans.find((x) => x.memberId === p.id);
		if (plan && busyAt(plan, day, time)) return false;
		return !events.some(
			(e) =>
				!e.allDay &&
				e.memberIds.includes(p.id) &&
				localTime(e.startAt, family.timezone) < end &&
				localTime(e.endAt, family.timezone) > time
		);
	});
	return { free, parents: parents.length };
}

export async function earlyEnd(
	family: Pick<Family, 'id' | 'timezone'>,
	actor: { id: string; displayName: string } | null,
	childId: string,
	offset: number,
	time: string
): Promise<string> {
	const [child] = await db
		.select({ id: members.id, displayName: members.displayName, role: members.role })
		.from(members)
		.where(and(eq(members.id, childId), eq(members.familyId, family.id)));
	if (!child || child.role !== 'child')
		return 'Für welches Kind? Zum Beispiel: Ben hat heute um halb zwölf aus.';
	if (offset < 0 || offset > 14) return 'Das geht nur für die nächsten zwei Wochen.';
	const day = addDays(todayFor(family), offset);
	await db
		.insert(escortChanges)
		.values({
			familyId: family.id,
			memberId: child.id,
			day,
			kind: 'pick',
			status: 'open',
			escortId: null,
			time,
			note: 'Früher Schluss',
			// Ausdrücklich für diesen Tag gesagt: gilt auch an Ferien- und Feiertagen (Betreuung)
			holiday: true,
			changedBy: actor?.id ?? null
		})
		.onConflictDoUpdate({
			target: [escortChanges.memberId, escortChanges.day, escortChanges.kind],
			set: {
				status: 'open',
				escortId: null,
				driver: null,
				time,
				note: 'Früher Schluss',
				holiday: true,
				changedBy: actor?.id ?? null,
				updatedAt: new Date()
			}
		});
	publish(family.id, 'morning');
	const { free, parents } = await freeParentsAt(family, day, time);
	const text = earlyText(
		child.displayName,
		time,
		offset,
		free.map((p) => p.displayName),
		parents
	);
	notify(
		{ familyId: family.id, onlyParents: true },
		{
			kind: 'orga',
			title: `${child.displayName}: Schluss schon um ${time.replace(/^0/, '')}`,
			body: text,
			url: '/app/escort',
			tag: `escort-${child.id}-${day}-pick`,
			actions: [
				{
					action: 'take',
					title: '🙋 Ich hole ab',
					post: '/app/escort?/change',
					fields: { memberId: child.id, day, kind: 'pick', action: 'take' }
				}
			]
		}
	);
	return text;
}
