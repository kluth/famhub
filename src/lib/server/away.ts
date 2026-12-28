/**
 * Abwesende Erwachsene (P16): wer ist heute weg, Mitteilungen umleiten, Abendbericht.
 */
import { and, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	absences,
	choreCompletions,
	chores,
	families,
	medicationDoses,
	medications,
	members,
	noticeLog
} from './db/schema.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { hourIn } from '#lib/time.js';
import { escortDay, escortsDone } from '#lib/escort.js';
import { listEscortChanges, listEscortPlan } from './escort.js';

export type AwayAdult = {
	memberId: string;
	name: string;
	reason: string;
	toDay: string;
	note: string | null;
	standInId: string | null;
};

/** Erwachsene, die heute als abwesend eingetragen sind */
export async function awayAdults(familyId: string, day: string): Promise<AwayAdult[]> {
	const rows = await db
		.select({
			memberId: absences.memberId,
			name: members.displayName,
			reason: absences.reason,
			toDay: absences.toDay,
			note: absences.note,
			standInId: absences.standInId
		})
		.from(absences)
		.innerJoin(members, eq(members.id, absences.memberId))
		.where(
			and(
				eq(absences.familyId, familyId),
				eq(members.role, 'parent'),
				lte(absences.fromDay, day),
				gte(absences.toDay, day)
			)
		);
	return rows.filter((r, i) => rows.findIndex((x) => x.memberId === r.memberId) === i);
}

/** Während der Abwesenheit still: Aufgaben und Müll kann man von unterwegs nicht erledigen */
export const QUIET_WHEN_AWAY = new Set(['chores', 'waste']);

/**
 * Mitteilungen umleiten: Was an eine abwesende Person ginge, bekommt auch ihre Vertretung;
 * Aufgaben und Müll gehen an Abwesende nicht.
 */
export async function awayRouting(familyId: string) {
	const [family] = await db
		.select({ timezone: families.timezone })
		.from(families)
		.where(eq(families.id, familyId));
	if (!family) return { extra: () => [] as string[], quiet: () => false };
	const away = await awayAdults(familyId, todayFor(family));
	return {
		/** Vertretungen für diese Empfänger */
		extra: (ids: string[]) =>
			away.filter((a) => ids.includes(a.memberId) && a.standInId).map((a) => a.standInId!),
		/** Diese Person bekommt diese Art Mitteilung gerade nicht */
		quiet: (memberId: string, kind: string) =>
			QUIET_WHEN_AWAY.has(kind) && away.some((a) => a.memberId === memberId)
	};
}

/** Abendbericht-Text für Eltern unterwegs */
export function reportText(input: {
	chores: { name: string; count: number }[];
	escorts: { child: string; kind: 'bring' | 'pick'; by: string }[];
	doses: { given: number; due: number };
}): string | null {
	const parts: string[] = [];
	for (const c of input.chores.filter((x) => x.count > 0)) {
		parts.push(`${c.name}: ${c.count} ${c.count === 1 ? 'Aufgabe' : 'Aufgaben'} erledigt`);
	}
	for (const e of input.escorts) {
		parts.push(`${e.child} ${e.kind === 'bring' ? 'gebracht' : 'abgeholt'} von ${e.by}`);
	}
	if (input.doses.due > 0)
		parts.push(`Medizin ${input.doses.given} von ${input.doses.due} gegeben`);
	return parts.length ? parts.join(' · ') : null;
}

/** Ab 19 Uhr: wer unterwegs ist, bekommt einmal am Tag einen kurzen Bericht von zu Hause */
export const REPORT_HOUR = 19;

export async function sendAwayReports(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < REPORT_HOUR) continue;
		const today = todayFor(family, now);
		const away = (await awayAdults(family.id, today)).filter(
			(a) => a.reason === 'away' || a.reason === 'vacation'
		);
		if (!away.length) continue;
		const people = await db
			.select({ id: members.id, name: members.displayName, role: members.role })
			.from(members)
			.where(eq(members.familyId, family.id));
		const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? '?';
		const kids = people.filter((p) => p.role === 'child');
		const done = await db
			.select({ memberId: choreCompletions.memberId })
			.from(choreCompletions)
			.innerJoin(chores, eq(chores.id, choreCompletions.choreId))
			.where(and(eq(choreCompletions.familyId, family.id), eq(choreCompletions.doneOn, today)));
		const [plan, changes] = await Promise.all([
			listEscortPlan(family.id),
			listEscortChanges(family.id, today, today)
		]);
		const hm = new Intl.DateTimeFormat('de-DE', {
			timeZone: family.timezone,
			hour: '2-digit',
			minute: '2-digit',
			hourCycle: 'h23'
		}).format(now);
		const escorts = escortsDone(
			escortDay(
				kids.map((k) => k.id),
				plan,
				changes,
				today
			),
			today,
			hm
		);
		const meds = await db
			.select({ id: medications.id, times: medications.times })
			.from(medications)
			.where(
				and(
					eq(medications.familyId, family.id),
					eq(medications.asNeeded, false),
					lte(medications.startOn, today),
					or(isNull(medications.endOn), gte(medications.endOn, today))
				)
			);
		const given = meds.length
			? await db
					.select({ id: medicationDoses.id })
					.from(medicationDoses)
					.where(
						and(
							inArray(
								medicationDoses.medicationId,
								meds.map((m) => m.id)
							),
							eq(medicationDoses.day, today)
						)
					)
			: [];
		const body = reportText({
			chores: kids.map((k) => ({
				name: k.name,
				count: done.filter((d) => d.memberId === k.id).length
			})),
			escorts: escorts.map((e) => ({
				child: nameOf(e.memberId),
				kind: e.kind,
				by: nameOf(e.escortId)
			})),
			doses: { given: given.length, due: meds.reduce((n, m) => n + m.times.length, 0) }
		});
		if (!body) continue;
		for (const a of away) {
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `awayreport:${a.memberId}:${today}` })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			sent++;
			notify(
				{ familyId: family.id, memberIds: [a.memberId] },
				{
					kind: 'family',
					title: '🏠 Heute zu Hause',
					body,
					url: '/app',
					tag: `awayreport-${today}`
				}
			);
		}
	}
	return sent;
}
