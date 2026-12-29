/** Wer bringt, wer holt ab: Wochenplan, Ausnahmen, Bitten um Übernahme und Lücken-Warnung. */
import { and, asc, eq, gte, inArray, isNull, like, lte } from 'drizzle-orm';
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
import { hourIn, localTime } from '#lib/time.js';
import { holidayName, schoolHolidayOn, type SchoolHoliday } from '#lib/holidays.js';
import {
	ADULT_REASONS,
	ESCORT_KINDS,
	TIME,
	absentOn,
	awayNotice,
	slotsOf,
	askNotice,
	escortDay,
	escortGaps,
	gapNotice,
	parseDrivers,
	parseEscortChoice,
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
	escortId: string | null;
	driver: string | null;
	altEscortId: string | null;
	altDriver: string | null;
	time: string;
}[];

/**
 * Formular „Wochenplan“: bring1..7 / pick1..7 (Mitglied oder „ext:Fahrer“), …Time1..7 und
 * …Alt1..7 (wer in B-Wochen fährt, leer = jede Woche gleich)
 */
export function parseEscortPlanForm(
	form: FormData,
	memberIds: Set<string>,
	drivers: string[] = []
): EscortPlanInput {
	const rows: EscortPlanInput = [];
	for (const kind of ESCORT_KINDS) {
		for (let weekday = 1; weekday <= 7; weekday++) {
			const choice = parseEscortChoice(raw(form, `${kind}${weekday}`), memberIds, drivers);
			const time = raw(form, `${kind}Time${weekday}`);
			if (time && !TIME.test(time)) throw new FormError('Bitte eine gültige Uhrzeit angeben.');
			if (choice === null) continue;
			if (choice === undefined) throw new FormError('Unbekannte Person.');
			// Fahrgemeinschaft im Wechsel: in B-Wochen fährt jemand anderes (P16)
			const alt = parseEscortChoice(raw(form, `${kind}Alt${weekday}`), memberIds, drivers);
			if (alt === undefined) throw new FormError('Unbekannte Person.');
			rows.push({
				weekday,
				kind,
				...choice,
				altEscortId: alt?.escortId ?? null,
				altDriver: alt?.driver ?? null,
				time
			});
		}
	}
	return rows;
}

async function driversOf(familyId: string): Promise<string[]> {
	const [row] = await db
		.select({ drivers: families.escortDrivers })
		.from(families)
		.where(eq(families.id, familyId));
	return row?.drivers ?? [];
}

/** Fahrer ohne Konto speichern (eine Zeile je Fahrer) */
export async function saveDrivers(familyId: string, text: string) {
	const drivers = parseDrivers(text);
	await db.update(families).set({ escortDrivers: drivers }).where(eq(families.id, familyId));
	publish(familyId, 'morning');
	return drivers;
}

export async function saveEscortPlan(familyId: string, memberId: string, form: FormData) {
	const ids = await familyMemberIds(familyId);
	if (!UUID.test(memberId) || !ids.has(memberId)) throw new FormError('Unbekannte Person.');
	const rows = parseEscortPlanForm(form, ids, await driversOf(familyId));
	await db.transaction(async (tx) => {
		await tx.delete(escortPlan).where(eq(escortPlan.memberId, memberId));
		if (rows.length) {
			await tx.insert(escortPlan).values(rows.map((r) => ({ ...r, familyId, memberId })));
		}
	});
	publish(familyId, 'morning');
}

/**
 * Einzelne Fahrt für jede Person (P16): „Oma am Donnerstag um 10 zum Arzt“. Ohne Fahrer ist sie
 * offen und die Eltern werden gefragt.
 */
export async function addRide(
	family: Pick<Family, 'id' | 'timezone'>,
	actor: Pick<Member, 'id' | 'displayName'>,
	form: FormData
) {
	const memberId = raw(form, 'memberId');
	const day = raw(form, 'day');
	const kind = raw(form, 'kind') || 'bring';
	const time = raw(form, 'time');
	const note = raw(form, 'note').replace(/\s+/g, ' ').trim().slice(0, 60) || null;
	if (!isEscortKind(kind)) throw new FormError('Bitte Bringen oder Abholen wählen.');
	const today = todayFor(family);
	if (!DATE.test(day) || day < today || day > addDays(today, 60)) {
		throw new FormError('Bitte einen Tag in den nächsten zwei Monaten wählen.', 'day');
	}
	if (time && !TIME.test(time)) throw new FormError('Bitte eine gültige Uhrzeit angeben.', 'time');
	const ids = await familyMemberIds(family.id);
	if (!UUID.test(memberId) || !ids.has(memberId)) {
		throw new FormError('Bitte wählen, wer gefahren wird.', 'memberId');
	}
	const choice = parseEscortChoice(raw(form, 'escort'), ids, await driversOf(family.id));
	if (choice === undefined) throw new FormError('Unbekannte Person.', 'escort');
	const status = choice ? 'taken' : 'open';
	const values = {
		status,
		escortId: choice?.escortId ?? null,
		driver: choice?.driver ?? null,
		note,
		time: time || null,
		changedBy: actor.id
	};
	await db
		.insert(escortChanges)
		.values({ memberId, familyId: family.id, day, kind, ...values })
		.onConflictDoUpdate({
			target: [escortChanges.memberId, escortChanges.day, escortChanges.kind],
			set: { ...values, updatedAt: new Date() }
		});
	publish(family.id, 'morning');
	if (!choice) {
		const [who] = await db
			.select({ name: members.displayName })
			.from(members)
			.where(eq(members.id, memberId));
		notify(
			{ familyId: family.id, onlyParents: true, exceptMemberId: actor.id },
			{
				kind: 'orga',
				...askNotice(actor.displayName, who?.name ?? '?', kind, day),
				url: '/app/escort',
				tag: `escort-${memberId}-${day}-${kind}`
			}
		);
	}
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
	if (!UUID.test(childId)) throw new FormError('Unbekannte Person.');
	const [child] = await db
		.select({ id: members.id, displayName: members.displayName })
		.from(members)
		.where(and(eq(members.id, childId), eq(members.familyId, family.id)));
	if (!child) throw new FormError('Unbekannte Person.');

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
	let driver: string | null = null;
	if (action === 'take') escortId = actor.id;
	if (action === 'assign') {
		const choice = parseEscortChoice(
			raw(form, 'escortId'),
			await familyMemberIds(family.id),
			await driversOf(family.id)
		);
		if (!choice) throw new FormError('Unbekannte Person.');
		({ escortId, driver } = choice);
	}
	const status = action === 'cant' ? 'open' : action === 'off' ? 'off' : 'taken';
	await db
		.insert(escortChanges)
		.values({ ...key, familyId: family.id, status, escortId, driver, changedBy: actor.id })
		.onConflictDoUpdate({
			target: [escortChanges.memberId, escortChanges.day, escortChanges.kind],
			set: { status, escortId, driver, changedBy: actor.id, updatedAt: new Date() }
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
	if (!UUID.test(childId)) throw new FormError('Bitte wählen, wer ausfällt.', 'memberId');
	const [child] = await db
		.select({ id: members.id, role: members.role, displayName: members.displayName })
		.from(members)
		.where(and(eq(members.id, childId), eq(members.familyId, family.id)));
	if (!child || child.role === 'guest') {
		throw new FormError('Bitte wählen, wer ausfällt.', 'memberId');
	}
	const adult = child.role === 'parent';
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
	if (
		!isAbsenceReason(reason) ||
		(adult && !(ADULT_REASONS as readonly string[]).includes(reason))
	) {
		throw new FormError('Bitte einen Grund wählen.', 'reason');
	}
	// Erwachsene (P16): Notiz und wer übernimmt
	const note = adult ? raw(form, 'note').trim().slice(0, 60) || null : null;
	let standInId: string | null = null;
	if (adult && raw(form, 'standInId')) {
		standInId = raw(form, 'standInId');
		if (standInId === child.id || !(await familyMemberIds(family.id)).has(standInId)) {
			throw new FormError('Bitte jemand anderen wählen.', 'standInId');
		}
	}
	const [row] = await db
		.insert(absences)
		.values({
			familyId: family.id,
			memberId: child.id,
			fromDay,
			toDay,
			reason,
			note,
			standInId,
			createdBy: actor.id
		})
		.returning({ id: absences.id });
	publish(family.id, 'morning');
	if (adult && toDay >= today) {
		await coverForAdult(family, child, {
			id: row.id,
			fromDay: fromDay > today ? fromDay : today,
			toDay,
			reason,
			standInId,
			actorId: actor.id
		});
	} else if (reason === 'sick' && toDay >= today) {
		// Krank-Kaskade: Bringen/Abholen absagen, Eltern informieren (nicht blockierend)
		const from = fromDay > today ? fromDay : today;
		void import('./sick.js')
			.then((m) => m.sickCascade(family, child, from, toDay, actor.id))
			.catch((e: unknown) => console.error('Krank-Kaskade', e));
	}
	return row.id;
}

/**
 * Ein Erwachsener fällt aus (P16): sein Bringen/Abholen wird offen oder geht an die Vertretung.
 * Die Änderungen hängen an der Abwesenheit und fallen mit ihr wieder weg. Die anderen Eltern
 * bekommen eine Mitteilung.
 */
async function coverForAdult(
	family: Pick<Family, 'id' | 'timezone'>,
	adult: Pick<Member, 'id' | 'displayName'>,
	a: {
		id: string;
		fromDay: string;
		toDay: string;
		reason: string;
		standInId: string | null;
		actorId: string;
	}
) {
	const last = a.toDay < addDays(a.fromDay, 60) ? a.toDay : addDays(a.fromDay, 60);
	const days: string[] = [];
	for (let d = a.fromDay; d <= last; d = addDays(d, 1)) days.push(d);
	const [famRow] = await db
		.select({ state: families.state })
		.from(families)
		.where(eq(families.id, family.id));
	const kids = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.familyId, family.id), eq(members.role, 'child')));
	const childIds = kids.map((k) => k.id);
	const [plan, changes, school, holidayFree, away] = await Promise.all([
		listEscortPlan(family.id),
		listEscortChanges(family.id, a.fromDay, last),
		schoolHolidaysFor(famRow?.state ?? null),
		holidayFreeMap(family.id),
		listAbsences(family.id, a.fromDay, last)
	]);
	const slots = slotsOf(adult.id, childIds, plan, changes, days, (day) =>
		freeChildren(day, famRow?.state ?? null, school, holidayFree, childIds, away)
	);
	for (const slot of slots) {
		const status = a.standInId ? 'taken' : 'open';
		await db
			.insert(escortChanges)
			.values({
				memberId: slot.memberId,
				familyId: family.id,
				day: slot.day,
				kind: slot.kind,
				status,
				escortId: a.standInId,
				changedBy: a.actorId,
				absenceId: a.id
			})
			.onConflictDoUpdate({
				target: [escortChanges.memberId, escortChanges.day, escortChanges.kind],
				set: { status, escortId: a.standInId, absenceId: a.id, updatedAt: new Date() }
			});
	}
	if (slots.length) publish(family.id, 'morning');
	let standIn: string | null = null;
	if (a.standInId) {
		const [row] = await db
			.select({ displayName: members.displayName })
			.from(members)
			.where(eq(members.id, a.standInId));
		standIn = row?.displayName ?? null;
	}
	notify(
		{ familyId: family.id, onlyParents: true, exceptMemberId: adult.id },
		{
			kind: 'orga',
			...awayNotice(adult.displayName, a.reason, a.fromDay, a.toDay, slots.length, standIn),
			url: '/app/escort',
			tag: `away-${a.id}`
		}
	);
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
			await db
				.delete(escortChanges)
				.where(and(eq(escortChanges.absenceId, a.id), gte(escortChanges.day, today)));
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

/**
 * Wer ist an dem Tag frei? Kinder nach Feiertag, Ferien und Ausfall; Erwachsene, die gefahren
 * werden (P16), nur nach eingetragener Abwesenheit.
 */
export function freeOn(
	day: string,
	state: string | null,
	school: SchoolHoliday[],
	holidayFree: Map<string, boolean>,
	people: { id: string; role: string }[],
	absences: AbsenceLike[] = []
): Set<string> {
	const kids = people.filter((p) => p.role === 'child').map((p) => p.id);
	const free = freeChildren(day, state, school, holidayFree, kids, absences);
	const absent = absentOn(absences, day);
	for (const p of people) if (p.role !== 'child' && absent.has(p.id)) free.add(p.id);
	return free;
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
		const ids = [...new Set(open.map((c) => c.memberId))];
		const people = await db
			.select({ id: members.id, displayName: members.displayName, role: members.role })
			.from(members)
			.where(inArray(members.id, ids));
		const free = freeOn(
			tomorrow,
			family.state,
			await schoolHolidaysFor(family.state),
			await holidayFreeMap(family.id),
			people,
			await listAbsences(family.id, tomorrow, tomorrow)
		);
		const gaps = escortGaps(escortDay(ids, plan, changes, tomorrow, free));
		if (!gaps.length) continue;
		const names = new Map(people.map((m) => [m.id, m.displayName]));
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

const HOME_PREFIX = 'home:';

/**
 * „Wieder zu Hause“ (P16): wer gefahren hat, meldet die Rückkehr – die anderen bekommen eine
 * Nachricht. Je Person, Tag und Fahrt nur einmal.
 */
export async function markHome(
	family: Pick<Family, 'id' | 'timezone'>,
	actor: Pick<Member, 'id' | 'displayName'>,
	form: FormData
): Promise<boolean> {
	const memberId = raw(form, 'memberId');
	const kind = raw(form, 'kind');
	const day = todayFor(family);
	if (!isEscortKind(kind)) throw new FormError('Unbekannte Fahrt.');
	if (!UUID.test(memberId)) throw new FormError('Unbekannte Person.');
	const [person] = await db
		.select({ name: members.displayName })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, family.id)));
	if (!person) throw new FormError('Unbekannte Person.');
	const key = `${HOME_PREFIX}${memberId}:${day}:${kind}`;
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId: family.id, key })
		.onConflictDoNothing()
		.returning({ key: noticeLog.key });
	if (!fresh) return false;
	publish(family.id, 'morning');
	const self = memberId === actor.id;
	notify(
		{ familyId: family.id, exceptMemberId: actor.id },
		{
			kind: 'orga',
			title: `🏠 ${person.name} ist wieder zu Hause`,
			body: self
				? 'Gerade selbst gemeldet.'
				: `${actor.displayName} hat ${kind === 'pick' ? 'abgeholt' : 'gebracht'} und meldet: gut angekommen.`,
			url: '/app/escort',
			tag: key
		}
	);
	return true;
}

/** Heute gemeldete Rückkehr: „memberId:kind“ → Uhrzeit */
export async function homesToday(family: Pick<Family, 'id' | 'timezone'>) {
	const day = todayFor(family);
	const rows = await db
		.select({ key: noticeLog.key, at: noticeLog.createdAt })
		.from(noticeLog)
		.where(and(eq(noticeLog.familyId, family.id), like(noticeLog.key, `${HOME_PREFIX}%:${day}:%`)));
	return rows.map((r) => {
		const [, memberId, , kind] = r.key.split(':');
		return { memberId, kind, at: localTime(r.at, family.timezone) };
	});
}
