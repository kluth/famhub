/**
 * Wochenbriefing (P2): sonntags ab 18 Uhr einmal an die Eltern, dieselbe Zusammenfassung,
 * die das Tablet auf „Was steht diese Woche an?“ vorliest.
 */
import { isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, noticeLog } from './db/schema.js';
import { listFamilyMembers } from './families.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { weekDays, weekStart } from './voice/queries.js';
import { hourIn } from '#lib/time.js';
import { isoWeekday } from '#lib/chores/schedule.js';
import { weekBrief } from '#lib/voice/answers.js';

export const BRIEF_HOUR = 18;

export async function sendWeekBriefs(now = new Date()) {
	const list = await db.select().from(families).where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		const today = todayFor(family, now);
		if (isoWeekday(today) !== 7 || hourIn(now, family.timezone) < BRIEF_HOUR) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `weekbrief:${today}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		const members = await listFamilyMembers(family.id);
		const parents = members.filter((m) => m.role === 'parent');
		// Jede Person sieht nur, was sie auch im Kalender sehen darf
		for (const p of parents) {
			const { start, days } = weekStart(today, false);
			const brief = weekBrief(
				await weekDays(family, members, { kind: 'member', memberId: p.id }, start, days),
				today
			);
			notify(
				{ familyId: family.id, memberIds: [p.id] },
				{
					kind: 'calendar',
					title: '🗓️ Die neue Woche',
					body: brief.say.replace(/^Deine Woche\. /, ''),
					url: '/app/calendar',
					tag: `weekbrief-${today}`
				}
			);
			sent++;
		}
	}
	return sent;
}
