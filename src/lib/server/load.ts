/** Belastungs-Überblick (DZ-15): Termine, Fahrten und Fristen je Elternteil für 7 Tage */
import { and, eq, gte, isNull, lte } from 'drizzle-orm';
import { db } from './db/index.js';
import { deadlines, type Family, type Member } from './db/schema.js';
import { eventsForDays } from './calendar.js';
import { escortLines } from './voice/queries.js';
import { addDays } from '#lib/chores/schedule.js';
import { localDate } from '#lib/time.js';
import { loadSummary, type LoadItem, type ParentLoad } from '#lib/load.js';

export const LOAD_DAYS = 7;

export async function parentLoads(family: Family, members: Member[], today: string) {
	const parents = members.filter((m) => m.role === 'parent');
	const end = addDays(today, LOAD_DAYS - 1);
	const days = Array.from({ length: LOAD_DAYS }, (_, i) => addDays(today, i));
	const [rides, dues] = await Promise.all([
		Promise.all(days.map(async (day) => ({ day, lines: await escortLines(family, members, day) }))),
		db
			.select({ title: deadlines.title, due: deadlines.due, memberId: deadlines.memberId })
			.from(deadlines)
			.where(
				and(
					eq(deadlines.familyId, family.id),
					isNull(deadlines.doneAt),
					gte(deadlines.due, today),
					lte(deadlines.due, end)
				)
			)
	]);
	const rows: ParentLoad[] = [];
	for (const p of parents) {
		const events = await eventsForDays(family, today, LOAD_DAYS, {
			kind: 'member',
			memberId: p.id
		});
		const items: LoadItem[] = [
			...events
				.filter((e) => e.memberIds.includes(p.id))
				.map((e) => ({
					day: e.allDay ? (e.startDate ?? today) : localDate(e.startAt, family.timezone),
					kind: 'event' as const,
					label: e.title
				})),
			...rides.flatMap(({ day, lines }) =>
				lines
					.filter((l) => l.escortId === p.id && l.status !== 'off')
					.map((l) => ({
						day,
						kind: 'ride' as const,
						label: `${l.child} ${l.kind === 'bring' ? 'bringen' : 'abholen'}`
					}))
			),
			...dues
				.filter((d) => d.memberId === p.id)
				.map((d) => ({ day: d.due, kind: 'due' as const, label: d.title }))
		];
		rows.push({ id: p.id, name: p.displayName, items });
	}
	return { rows, summary: loadSummary(rows) };
}
