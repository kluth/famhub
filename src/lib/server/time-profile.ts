/**
 * Zeitprofile (P8): wirksame Aufsteh- und Schlafenszeiten je Kind (Schule, Ferien, krank,
 * Ausnahmen), Ferien-Nachtruhe, Schulstart-Checkliste und die Aufgabe „Baum abschmücken“.
 */
import { and, eq, gte, inArray, isNotNull, isNull, lte } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import {
	chores,
	eveningPlans,
	families,
	members,
	noticeLog,
	timeExceptions,
	type Family
} from './db/schema.js';
import { freeChildren, holidayFreeMap, listAbsences } from './escort.js';
import { schoolHolidaysFor } from './holidays.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import { pickupsBetween } from './waste.js';
import { addDays } from '#lib/chores/schedule.js';
import { holidayName, schoolHolidayOn } from '#lib/holidays.js';
import { hourIn } from '#lib/time.js';
import { isTreePickup } from '#lib/waste.js';
import {
	bedtimeOn,
	clockText,
	dayKind,
	effectiveWakeTimes,
	wakeOn,
	type DayKind,
	type TimeException,
	type TimeProfile
} from '#lib/time-profile.js';
import { dayWords } from '#lib/voice/intents.js';

type FamilyRef = Pick<Family, 'id' | 'timezone' | 'state'>;
/** So weit voraus rechnen wir Tage (7 für die Ampel, plus Eingewöhnung) */
const AHEAD = 16;

/** Art jedes Tages je Kind zwischen `from` und `to` */
export async function dayKinds(family: FamilyRef, childIds: string[], from: string, to: string) {
	const [school, holidayFree, away] = await Promise.all([
		schoolHolidaysFor(family.state),
		holidayFreeMap(family.id),
		listAbsences(family.id, from, to)
	]);
	const sick = away.filter((a) => a.reason === 'sick');
	const cache = new Map<string, Set<string>>();
	const freeOn = (day: string) => {
		let set = cache.get(day);
		if (!set) {
			set = freeChildren(day, family.state, school, holidayFree, childIds, away);
			cache.set(day, set);
		}
		return set;
	};
	return (childId: string) =>
		(day: string): DayKind =>
			dayKind(
				day,
				freeOn(day).has(childId),
				sick.some((a) => a.memberId === childId && a.fromDay <= day && a.toDay >= day)
			);
}

/** Geltende (von Eltern bestätigte) Ausnahmen */
export async function exceptionsBetween(familyId: string, from: string, to: string) {
	const rows = await db
		.select()
		.from(timeExceptions)
		.where(
			and(
				eq(timeExceptions.familyId, familyId),
				gte(timeExceptions.day, from),
				lte(timeExceptions.day, to)
			)
		);
	return rows;
}

const toException = (r: { day: string; which: string; time: string }): TimeException => ({
	day: r.day,
	which: r.which === 'bed' ? 'bed' : 'wake',
	time: r.time
});

/**
 * Wirksame Zeiten aller Kinder mit Abendplan: Ampel (7 Tage nach Wochentag), Schlafenszeit heute
 * und morgen früh. `pending`: Ausnahmen, die noch auf Eltern warten.
 */
export async function timeProfiles(family: FamilyRef, now = new Date()) {
	const today = todayFor(family, now);
	const [plans, kids] = await Promise.all([
		db.select().from(eveningPlans).where(eq(eveningPlans.familyId, family.id)),
		db
			.select({ id: members.id, bedtime: members.bedtime, role: members.role })
			.from(members)
			.where(eq(members.familyId, family.id))
	]);
	const children = kids.filter((k) => k.role === 'child');
	const [kindFor, exceptions] = await Promise.all([
		dayKinds(
			family,
			children.map((c) => c.id),
			addDays(today, -1),
			addDays(today, AHEAD)
		),
		exceptionsBetween(family.id, addDays(today, -1), addDays(today, AHEAD))
	]);
	return children.map((kid) => {
		const plan = plans.find((p) => p.memberId === kid.id);
		const profile: TimeProfile = {
			wakeTimes: plan?.wakeTimes ?? Array<string>(7).fill(''),
			holidayWake: plan?.holidayWake ?? null,
			bedtime: kid.bedtime,
			holidayBedtime: plan?.holidayBedtime ?? null,
			easeDays: plan?.easeDays ?? 0,
			dstZone: plan?.dstEase ? family.timezone : null
		};
		const own = exceptions.filter((e) => e.memberId === kid.id);
		const valid = own.filter((e) => e.approvedBy).map(toException);
		const kindOf = kindFor(kid.id);
		return {
			memberId: kid.id,
			kind: kindOf(today),
			wakeTimes: effectiveWakeTimes(profile, today, kindOf, valid),
			wakeTomorrow: wakeOn(profile, addDays(today, 1), kindOf, valid) || null,
			bedtime: bedtimeOn(profile, today, kindOf, valid),
			yellowMinutes: plan?.yellowMinutes ?? 15,
			hasPlan: !!plan,
			pending: own
				.filter((e) => !e.approvedBy && e.day >= today)
				.map((e) => ({ id: e.id, day: e.day, which: e.which, time: e.time }))
		};
	});
}

/** Aufstehen und Schlafenszeit je Kind und Tag in einem Zeitraum (Übergabe-Briefing, P16) */
export async function timesBetween(
	family: FamilyRef,
	childIds: string[],
	from: string,
	to: string
) {
	if (!childIds.length)
		return new Map<string, { day: string; wake: string; bed: string | null }[]>();
	const [plans, kids, kindFor, exceptions] = await Promise.all([
		db.select().from(eveningPlans).where(eq(eveningPlans.familyId, family.id)),
		db
			.select({ id: members.id, bedtime: members.bedtime })
			.from(members)
			.where(inArray(members.id, childIds)),
		dayKinds(family, childIds, addDays(from, -1), addDays(to, 1)),
		exceptionsBetween(family.id, from, to)
	]);
	const out = new Map<string, { day: string; wake: string; bed: string | null }[]>();
	for (const kid of kids) {
		const plan = plans.find((p) => p.memberId === kid.id);
		const profile: TimeProfile = {
			wakeTimes: plan?.wakeTimes ?? Array<string>(7).fill(''),
			holidayWake: plan?.holidayWake ?? null,
			bedtime: kid.bedtime,
			holidayBedtime: plan?.holidayBedtime ?? null,
			easeDays: plan?.easeDays ?? 0,
			dstZone: plan?.dstEase ? family.timezone : null
		};
		const valid = exceptions.filter((e) => e.memberId === kid.id && e.approvedBy).map(toException);
		const kindOf = kindFor(kid.id);
		const days: { day: string; wake: string; bed: string | null }[] = [];
		for (let d = from; d <= to; d = addDays(d, 1)) {
			days.push({
				day: d,
				wake: wakeOn(profile, d, kindOf, valid),
				bed: bedtimeOn(profile, d, kindOf, valid)
			});
		}
		out.set(kid.id, days);
	}
	return out;
}

export type ExceptionInput = {
	memberId: string;
	day: string;
	which: 'wake' | 'bed';
	time: string;
	/** Wer fragt; Eltern gelten sofort */
	by: { id: string; role: string; displayName?: string } | null;
	approved: boolean;
};

/** Ausnahme eintragen oder erbitten. Ergebnis: gilt sofort oder wartet auf die Eltern. */
export async function setException(family: FamilyRef, input: ExceptionInput) {
	const [row] = await db
		.insert(timeExceptions)
		.values({
			familyId: family.id,
			memberId: input.memberId,
			day: input.day,
			which: input.which,
			time: input.time,
			requestedBy: input.by?.id ?? null,
			approvedBy: input.approved ? (input.by?.id ?? null) : null
		})
		.onConflictDoUpdate({
			target: [timeExceptions.memberId, timeExceptions.day, timeExceptions.which],
			set: {
				time: input.time,
				requestedBy: input.by?.id ?? null,
				approvedBy: input.approved ? (input.by?.id ?? null) : null
			}
		})
		.returning();
	publish(family.id, 'together');
	if (!input.approved && row) {
		const [kid] = await db
			.select({ displayName: members.displayName })
			.from(members)
			.where(eq(members.id, input.memberId));
		const what =
			input.which === 'wake'
				? `bis ${clockText(input.time)} schlafen`
				: `erst um ${clockText(input.time)} ins Bett`;
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'family',
				title: `⏰ ${kid?.displayName ?? 'Ein Kind'} möchte ${dayWords(dayDiff(todayFor(family), input.day), todayFor(family))} ${what}`,
				body: 'Mit 👍 gilt es – sonst bleibt alles wie geplant.',
				url: '/app/evening',
				tag: `time-${row.id}`,
				actions: [
					{
						action: 'approve',
						title: '👍 Passt',
						post: '/app/evening?/approveException',
						fields: { id: row.id }
					}
				]
			}
		);
	}
	return row;
}

function dayDiff(from: string, to: string) {
	return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

export async function approveException(familyId: string, id: string, parentId: string) {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
	const rows = await db
		.update(timeExceptions)
		.set({ approvedBy: parentId })
		.where(and(eq(timeExceptions.id, id), eq(timeExceptions.familyId, familyId)))
		.returning({ id: timeExceptions.id });
	publish(familyId, 'together');
	return rows.length > 0;
}

export async function removeException(familyId: string, id: string) {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return;
	await db
		.delete(timeExceptions)
		.where(and(eq(timeExceptions.id, id), eq(timeExceptions.familyId, familyId)));
	publish(familyId, 'together');
}

/** Ist heute für die Familie frei (Feiertag oder Schulferien)? */
export async function freeToday(family: FamilyRef, now = new Date()) {
	const today = todayFor(family, now);
	if (holidayName(today, family.state)) return true;
	return !!schoolHolidayOn(today, await schoolHolidaysFor(family.state));
}

/** Ende der Nachtruhe heute: an freien Tagen das Ferienprofil */
export async function nightEndToday(
	family: FamilyRef & Pick<Family, 'nightEnd' | 'holidayNightEnd'>,
	now = new Date()
) {
	if (family.holidayNightEnd === null || family.holidayNightEnd === undefined) {
		return family.nightEnd;
	}
	return (await freeToday(family, now)) ? family.holidayNightEnd : family.nightEnd;
}

// ── Im Hintergrund ──────────────────────────────────────────────────────────

/** Tage vor dem ersten Schultag, ab denen die Schulstart-Aufgaben kommen */
export const SCHOOL_START_DAYS = 3;
/** So lange vorher kommt „Baum abschmücken“ */
const TREE_DAYS = 7;

/** Schulstart-Checkliste als Aufgaben für die Schulkinder – einmal je Ferien */
export async function sendSchoolStart(now = new Date()) {
	const list = await db
		.select()
		.from(families)
		.where(and(isNull(families.disabledAt), isNotNull(families.state)));
	let made = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR || !family.schoolStartList.length)
			continue;
		const today = todayFor(family, now);
		const holiday = (await schoolHolidaysFor(family.state)).find((h) => {
			const firstDay = addDays(h.end, 1);
			return firstDay > today && firstDay <= addDays(today, SCHOOL_START_DAYS) && h.start <= today;
		});
		if (!holiday) continue;
		const [kids, free] = await Promise.all([
			db
				.select({ id: members.id })
				.from(members)
				.where(and(eq(members.familyId, family.id), eq(members.role, 'child'))),
			holidayFreeMap(family.id)
		]);
		// Kita-Kinder ohne Schulferien brauchen keinen Ranzen
		const pupils = kids.map((k) => k.id).filter((id) => free.get(id) ?? true);
		if (!pupils.length) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `school-start:${holiday.end}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		for (const line of family.schoolStartList.slice(0, 10)) {
			const icon = line.match(/^\p{Extended_Pictographic}\uFE0F?/u)?.[0] ?? '🎒';
			const title = line.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '').slice(0, 60);
			if (!title) continue;
			await db.insert(chores).values({
				familyId: family.id,
				title,
				icon,
				points: 2,
				recurrence: 'once',
				assignment: 'each',
				assigneeIds: pupils
			});
		}
		made++;
		publish(family.id, 'chores');
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'chores',
				title: '🎒 Bald ist wieder Schule',
				body: `Die Schulstart-Liste steht bei den Kindern als Aufgaben (${holiday.name} enden).`,
				url: '/app/chores',
				tag: `school-start-${holiday.end}`
			}
		);
	}
	return made;
}

/** „Baum abschmücken“ eine Woche vor der Weihnachtsbaum-Abholung */
export async function sendTreeChores(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(isNull(families.disabledAt));
	let made = 0;
	for (const family of list) {
		const today = todayFor(family, now);
		const tree = (await pickupsBetween(family.id, today, addDays(today, TREE_DAYS))).find(
			isTreePickup
		);
		if (!tree) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `tree:${tree.date}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		await db.insert(chores).values({
			familyId: family.id,
			title: 'Baum abschmücken',
			icon: '🎄',
			points: 5,
			recurrence: 'once',
			assignment: 'anyone',
			assigneeIds: []
		});
		made++;
		publish(family.id, 'chores');
	}
	return made;
}

/** Für das Tablet: Ausnahmen, auf die die Eltern noch nicht reagiert haben */
export async function pendingExceptions(familyId: string, memberIds: string[]) {
	if (!memberIds.length) return [];
	return db
		.select()
		.from(timeExceptions)
		.where(
			and(
				eq(timeExceptions.familyId, familyId),
				inArray(timeExceptions.memberId, memberIds),
				isNull(timeExceptions.approvedBy)
			)
		);
}
