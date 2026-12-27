/** Wer bringt, wer holt ab: Wochenplan, Ausnahmen, Bitten um Übernahme und Lücken-Warnung. */
import { and, asc, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import {
	absences,
	escortChanges,
	escortPlan,
	families,
	members,
	morningPlans,
	noticeLog,
	type Family,
	type Member
} from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { schoolHolidaysFor } from './holidays.js';
import { FormError, raw } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { hourIn } from '#lib/time.js';
import { holidayName, schoolHolidayOn, type SchoolHoliday } from '#lib/holidays.js';
import {
	ESCORT_KINDS,
	TIME,
	absentOn,
	askNotice,
	escortDay,
	escortGaps,
	gapNotice,
	isAbsenceReason,
	isEscortKind,
	takenNotice,
	type AbsenceLike,
	type AbsenceReason,
	type EscortKind
} from '#lib/escort.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function listEscortPlan(familyId: string) {
	return db
		.select()
		.from(escortPlan)
		.where(eq(escortPlan.familyId, familyId))
		.orderBy(asc(escortPlan.weekday));
}

export function listEscortChanges(familyId: string, from: string, to: string) {
	return db
		.select()
		.from(escortChanges)
		.where(
			and(
				eq(escortChanges.familyId, familyId),
				gte(escortChanges.day, from),
				lte(escortChanges.day, to)
			)
		);
}

async function familyMemberIds(familyId: string): Promise<Set<string>> {
	const rows = await db
		.select({ id: members.id })
		.from(members)
		.where(eq(members.familyId, familyId));
	return new Set(rows.map((r) => r.id));
}

export type EscortPlanInput = {
	weekday: number;
	kind: EscortKind;
	escortId: string;
	time: string;
}[];

/** Formular „Wochenplan“ eines Kindes: bring1..7 / pick1..7 (Mitglied) und …Time1..7 */
export function parseEscortPlanForm(form: FormData, memberIds: Set<string>): EscortPlanInput {
	const rows: EscortPlanInput = [];
	for (const kind of ESCORT_KINDS) {
		for (let weekday = 1; weekday <= 7; weekday++) {
			const escortId = raw(form, `${kind}${weekday}`);
			const time = raw(form, `${kind}Time${weekday}`);
			if (time && !TIME.test(time)) throw new FormError('Bitte eine gültige Uhrzeit angeben.');
			if (!escortId) continue;
			if (!memberIds.has(escortId)) throw new FormError('Unbekannte Person.');
			rows.push({ weekday, kind, escortId, time });
		}
	}
	return rows;
}

export async function saveEscortPlan(familyId: string, childId: string, form: FormData) {
	const ids = await familyMemberIds(familyId);
	if (!UUID.test(childId) || !ids.has(childId)) throw new FormError('Unbekanntes Kind.');
	const rows = parseEscortPlanForm(form, ids);
	await db.transaction(async (tx) => {
		await tx.delete(escortPlan).where(eq(escortPlan.memberId, childId));
		if (rows.length) {
			await tx.insert(escortPlan).values(rows.map((r) => ({ ...r, familyId, memberId: childId })));
		}
	});
	publish(familyId, 'morning');
}

export type EscortAction = 'cant' | 'take' | 'off' | 'reset' | 'assign';
const ACTIONS: EscortAction[] = ['cant', 'take', 'off', 'reset', 'assign'];

/**
 * Ausnahme für einen Tag. „cant“ fragt die anderen Eltern per Push, „take“ übernimmt selbst,
 * „assign“ trägt jemand anderen ein, „off“: fällt aus, „reset“: wieder wie geplant.
 */
export async function changeEscort(
	family: Pick<Family, 'id' | 'timezone'>,
	actor: Pick<Member, 'id' | 'displayName'>,
	form: FormData
) {
	const childId = raw(form, 'memberId');
	const day = raw(form, 'day');
	const kind = raw(form, 'kind');
	const action = raw(form, 'action') as EscortAction;
	if (!ACTIONS.includes(action)) throw new FormError('Unbekannte Aktion.');
	if (!isEscortKind(kind)) throw new FormError('Bitte Bringen oder Abholen wählen.');
	const today = todayFor(family);
	if (!DATE.test(day) || day < today || day > addDays(today, 60)) {
		throw new FormError('Bitte einen Tag in den nächsten zwei Monaten wählen.');
	}
	if (!UUID.test(childId)) throw new FormError('Unbekanntes Kind.');
	const [child] = await db
		.select({ id: members.id, displayName: members.displayName })
		.from(members)
		.where(and(eq(members.id, childId), eq(members.familyId, family.id)));
	if (!child) throw new FormError('Unbekanntes Kind.');

	const key = { memberId: child.id, day, kind };
	const where = and(
		eq(escortChanges.memberId, child.id),
		eq(escortChanges.day, day),
		eq(escortChanges.kind, kind)
	);
	if (action === 'reset') {
		await db.delete(escortChanges).where(where);
		publish(family.id, 'morning');
		return;
	}
	let escortId: string | null = null;
	if (action === 'take') escortId = actor.id;
	if (action === 'assign') {
		escortId = raw(form, 'escortId');
		if (!(await familyMemberIds(family.id)).has(escortId))
			throw new FormError('Unbekannte Person.');
	}
	const status = action === 'cant' ? 'open' : action === 'off' ? 'off' : 'taken';
	await db
		.insert(escortChanges)
		.values({ ...key, familyId: family.id, status, escortId, changedBy: actor.id })
		.onConflictDoUpdate({
			target: [escortChanges.memberId, escortChanges.day, escortChanges.kind],
			set: { status, escortId, changedBy: actor.id, updatedAt: new Date() }
		});
	publish(family.id, 'morning');

	if (action === 'cant') {
		notify(
			{ familyId: family.id, onlyParents: true, exceptMemberId: actor.id },
			{
				kind: 'orga',
				...askNotice(actor.displayName, child.displayName, kind, day),
				url: '/app/escort',
				tag: `escort-${child.id}-${day}-${kind}`,
				actions: [
					{
						action: 'take',
						title: '🙋 Ich mache das',
						post: '/app/escort?/change',
						fields: { memberId: child.id, day, kind, action: 'take' }
					}
				]
			}
		);
	} else if (action === 'take') {
		notify(
			{ familyId: family.id, onlyParents: true, exceptMemberId: actor.id },
			{
				kind: 'orga',
				...takenNotice(actor.displayName, child.displayName, kind, day),
				url: '/app/escort',
				tag: `escort-${child.id}-${day}-${kind}`
			}
		);
	}
}

/** Kinder, die an diesem Tag frei haben (Feiertag, Ferien bei Schulkindern, eingetragener Ausfall) */
export function freeChildren(
	day: string,
	state: string | null,
	school: SchoolHoliday[],
	holidayFree: Map<string, boolean>,
	childIds: string[],
	absences: AbsenceLike[] = []
): Set<string> {
	if (holidayName(day, state)) return new Set(childIds);
	const absent = absentOn(absences, day);
	const ferien = schoolHolidayOn(day, school);
	return new Set(
		childIds.filter((id) => absent.has(id) || (!!ferien && (holidayFree.get(id) ?? true)))
	);
}

// ── Fällt aus ───────────────────────────────────────────────────────────────

/** Ausfälle, die den Zeitraum berühren */
export function listAbsences(familyId: string, from: string, to: string) {
	return db
		.select()
		.from(absences)
		.where(
			and(eq(absences.familyId, familyId), lte(absences.fromDay, to), gte(absences.toDay, from))
		)
		.orderBy(asc(absences.fromDay));
}

/** Längstens so viele Tage am Stück */
const MAX_ABSENCE_DAYS = 60;

/** Formular: Kind, von, bis (leer: nur ein Tag), Grund. Ab gestern (Punkte werden korrigiert). */
export async function addAbsence(
	family: Pick<Family, 'id' | 'timezone'>,
	actor: Pick<Member, 'id'>,
	form: FormData
) {
	const childId = raw(form, 'memberId');
	const fromDay = raw(form, 'from');
	const toDay = raw(form, 'to') || fromDay;
	const reason = raw(form, 'reason');
	if (!UUID.test(childId)) throw new FormError('Bitte ein Kind wählen.', 'memberId');
	const [child] = await db
		.select({ id: members.id, role: members.role, displayName: members.displayName })
		.from(members)
		.where(and(eq(members.id, childId), eq(members.familyId, family.id)));
	if (!child || child.role !== 'child') throw new FormError('Bitte ein Kind wählen.', 'memberId');
	if (!DATE.test(fromDay)) throw new FormError('Bitte ein Datum angeben.', 'from');
	if (!DATE.test(toDay) || toDay < fromDay) {
		throw new FormError('„Bis“ muss nach „von“ liegen.', 'to');
	}
	const today = todayFor(family);
	if (fromDay < addDays(today, -1)) {
		throw new FormError('Frühestens ab gestern.', 'from');
	}
	if (toDay > addDays(today, 365)) throw new FormError('Höchstens ein Jahr im Voraus.', 'to');
	if (toDay > addDays(fromDay, MAX_ABSENCE_DAYS - 1)) {
		throw new FormError(`Höchstens ${MAX_ABSENCE_DAYS} Tage am Stück.`, 'to');
	}
	if (!isAbsenceReason(reason)) throw new FormError('Bitte einen Grund wählen.', 'reason');
	const [row] = await db
		.insert(absences)
		.values({
			familyId: family.id,
			memberId: child.id,
			fromDay,
			toDay,
			reason,
			createdBy: actor.id
		})
		.returning({ id: absences.id });
	publish(family.id, 'morning');
	if (reason === 'sick' && toDay >= today) {
		// Krank-Kaskade: Bringen/Abholen absagen, Eltern informieren (nicht blockierend)
		const from = fromDay > today ? fromDay : today;
		void import('./sick.js')
			.then((m) => m.sickCascade(family, child, from, toDay, actor.id))
			.catch((e: unknown) => console.error('Krank-Kaskade', e));
	}
	return row.id;
}

/** Ausfall ab heute für `days` Tage (Tablet, Sprache) – über dasselbe Formular wie in der App */
export function addAbsenceDays(
	family: Pick<Family, 'id' | 'timezone'>,
	actor: Pick<Member, 'id'>,
	childId: string,
	reason: AbsenceReason,
	from: number,
	to: number
) {
	const today = todayFor(family);
	const form = new FormData();
	form.set('memberId', childId);
	form.set('from', addDays(today, from));
	form.set('to', addDays(today, to));
	form.set('reason', reason);
	return addAbsence(family, actor, form);
}

/**
 * Wieder da: Ausfälle des Kindes ab heute enden. Was gestern schon lief, endet gestern
 * (bleibt als Rückblick und für die Punkte), Späteres fällt weg. Gibt zurück, ob sich etwas
 * geändert hat.
 */
export async function endAbsence(family: Pick<Family, 'id' | 'timezone'>, childId: string) {
	const today = todayFor(family);
	const current = (await listAbsences(family.id, today, addDays(today, 400))).filter(
		(a) => a.memberId === childId
	);
	for (const a of current) {
		if (a.fromDay < today) {
			await db
				.update(absences)
				.set({ toDay: addDays(today, -1) })
				.where(eq(absences.id, a.id));
		} else await db.delete(absences).where(eq(absences.id, a.id));
	}
	if (current.length) publish(family.id, 'morning');
	return current.length > 0;
}

/** Wer fehlt an diesem Tag (eingetragener Ausfall)? */
export async function absentOnDay(familyId: string, day: string): Promise<Set<string>> {
	return new Set(absentOn(await listAbsences(familyId, day, day), day).keys());
}

/** Ausfall löschen („wieder da“) */
export async function removeAbsence(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(absences).where(and(eq(absences.id, id), eq(absences.familyId, familyId)));
	publish(familyId, 'morning');
}

export async function holidayFreeMap(familyId: string): Promise<Map<string, boolean>> {
	const rows = await db
		.select({ memberId: morningPlans.memberId, holidayFree: morningPlans.holidayFree })
		.from(morningPlans)
		.where(eq(morningPlans.familyId, familyId));
	return new Map(rows.map((r) => [r.memberId, r.holidayFree]));
}

/** Am Abend: Fehlt morgen jemand zum Bringen oder Abholen? Eltern bekommen eine Warnung. */
export async function sendEscortGaps(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone, state: families.state })
		.from(families)
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const tomorrow = addDays(todayFor(family, now), 1);
		const changes = await listEscortChanges(family.id, tomorrow, tomorrow);
		const open = changes.filter((c) => c.status === 'open');
		if (!open.length) continue;
		const plan = await listEscortPlan(family.id);
		const childIds = [...new Set(open.map((c) => c.memberId))];
		const free = freeChildren(
			tomorrow,
			family.state,
			await schoolHolidaysFor(family.state),
			await holidayFreeMap(family.id),
			childIds,
			await listAbsences(family.id, tomorrow, tomorrow)
		);
		const gaps = escortGaps(escortDay(childIds, plan, changes, tomorrow, free));
		if (!gaps.length) continue;
		const names = new Map(
			(
				await db
					.select({ id: members.id, displayName: members.displayName })
					.from(members)
					.where(inArray(members.id, childIds))
			).map((m) => [m.id, m.displayName])
		);
		for (const gap of gaps) {
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `escort:${gap.memberId}:${gap.day}:${gap.kind}` })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			sent++;
			notify(
				{ familyId: family.id, onlyParents: true },
				{
					kind: 'orga',
					...gapNotice(names.get(gap.memberId) ?? 'Kind', gap.kind, gap.day, gap.time),
					url: '/app/escort',
					tag: `escort-${gap.memberId}-${gap.day}-${gap.kind}`,
					actions: [
						{
							action: 'take',
							title: '🙋 Ich mache das',
							post: '/app/escort?/change',
							fields: { memberId: gap.memberId, day: gap.day, kind: gap.kind, action: 'take' }
						}
					]
				}
			);
		}
	}
	return sent;
}
