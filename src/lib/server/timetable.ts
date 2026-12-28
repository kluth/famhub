/**
 * P15: Stundenplan von Hand (für Kinder ohne WebUntis), Hortzeiten und der Schuljahres-Assistent.
 * Stunden von Hand fließen über `lessonsBetween` überall ein, wo sonst Untis-Stunden wirken
 * (Losgehzeit, Mitbringliste, Pendel-Hinweis).
 */
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import {
	families,
	members,
	noticeLog,
	schoolYearChecks,
	timetableEntries,
	untisLinks,
	type Family
} from './db/schema.js';
import { schoolHolidaysFor } from './holidays.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import { FormError, parseValidity, raw } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { holidayName, schoolHolidayOn } from '#lib/holidays.js';
import {
	SCHOOL_YEAR_CHECKS,
	manualLessons,
	schoolYearStart,
	type TimetableEntry
} from '#lib/school.js';
import { hourIn } from '#lib/time.js';

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f-]{36}$/i;
/** Mehr Zeilen braucht kein Wochenplan */
const MAX_ENTRIES_PER_CHILD = 60;

export async function listTimetable(familyId: string): Promise<TimetableEntry[]> {
	const rows = await db
		.select()
		.from(timetableEntries)
		.where(eq(timetableEntries.familyId, familyId))
		.orderBy(timetableEntries.weekday, timetableEntries.start);
	return rows.map((r) => ({
		id: r.id,
		memberId: r.memberId,
		weekday: r.weekday,
		start: r.start,
		end: r.end,
		subject: r.subject,
		kind: r.kind === 'care' ? 'care' : 'lesson',
		validFrom: r.validFrom,
		validUntil: r.validUntil
	}));
}

/** Ist dieser Tag schulfrei (Feiertag, Ferien, Wochenende)? */
export async function freeDays(family: Pick<Family, 'state'>) {
	const holidays = await schoolHolidaysFor(family.state);
	return (day: string) => {
		const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
		return (
			wd === 0 || wd === 6 || !!holidayName(day, family.state) || !!schoolHolidayOn(day, holidays)
		);
	};
}

/** Stunden aus dem Plan von Hand – nur für Kinder ohne WebUntis-Zuordnung */
export async function manualLessonsBetween(familyId: string, from: string, to: string) {
	const entries = await listTimetable(familyId);
	if (!entries.some((e) => e.kind === 'lesson')) return [];
	const [family] = await db
		.select({ state: families.state })
		.from(families)
		.where(eq(families.id, familyId));
	const linked = new Set(
		(
			await db
				.select({ memberId: untisLinks.memberId })
				.from(untisLinks)
				.where(eq(untisLinks.familyId, familyId))
		).map((l) => l.memberId)
	);
	const days: string[] = [];
	for (let d = from; d <= to && days.length < 400; d = addDays(d, 1)) days.push(d);
	const isFree = await freeDays(family ?? { state: null });
	return manualLessons(
		entries.filter((e) => !linked.has(e.memberId)),
		days,
		isFree
	);
}

export async function addTimetableEntry(familyId: string, form: FormData) {
	const memberId = raw(form, 'memberId');
	const [child] = UUID.test(memberId)
		? await db
				.select({ id: members.id })
				.from(members)
				.where(and(eq(members.id, memberId), eq(members.familyId, familyId)))
		: [];
	if (!child) throw new FormError('Bitte ein Kind wählen.');
	const kind: 'lesson' | 'care' = raw(form, 'kind') === 'care' ? 'care' : 'lesson';
	const weekdays = [...new Set(form.getAll('weekday').map(Number))].filter(
		(d) => Number.isInteger(d) && d >= 1 && d <= 5
	);
	if (!weekdays.length) throw new FormError('Bitte mindestens einen Wochentag wählen.', 'weekday');
	const start = raw(form, 'start');
	const end = raw(form, 'end');
	if (!HM.test(start) || !HM.test(end) || end <= start) {
		throw new FormError('Bitte Beginn und Ende angeben (Ende nach Beginn).', 'start');
	}
	const subject = (raw(form, 'subject').trim() || (kind === 'care' ? 'Hort' : '')).slice(0, 40);
	if (!subject) throw new FormError('Welches Fach?', 'subject');
	const { validFrom, validUntil } = parseValidity(form);
	const existing = (await listTimetable(familyId)).filter((e) => e.memberId === memberId);
	if (existing.length + weekdays.length > MAX_ENTRIES_PER_CHILD) {
		throw new FormError('Der Plan ist voll – bitte erst alte Zeilen löschen.');
	}
	await db.insert(timetableEntries).values(
		weekdays.map((weekday) => ({
			familyId,
			memberId,
			weekday,
			start,
			end,
			subject,
			kind,
			validFrom,
			validUntil
		}))
	);
	publish(familyId, 'travel');
	return weekdays.length;
}

export async function removeTimetableEntry(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(timetableEntries)
		.where(and(eq(timetableEntries.id, id), eq(timetableEntries.familyId, familyId)));
	publish(familyId, 'travel');
}

// ---------------------------------------------------------------------------
// Schuljahres-Assistent

export async function schoolYearFor(family: Pick<Family, 'id' | 'state'>, today: string) {
	const startsOn = schoolYearStart(today, await schoolHolidaysFor(family.state));
	if (!startsOn) return null;
	const done = await db
		.select({ memberId: schoolYearChecks.memberId, item: schoolYearChecks.item })
		.from(schoolYearChecks)
		.where(and(eq(schoolYearChecks.familyId, family.id), eq(schoolYearChecks.startsOn, startsOn)));
	return { startsOn, done: done.map((d) => `${d.memberId}:${d.item}`) };
}

export async function toggleSchoolYearCheck(
	family: Pick<Family, 'id' | 'state'>,
	today: string,
	memberId: string,
	item: string
) {
	const year = await schoolYearFor(family, today);
	if (!year) throw new FormError('Gerade steht kein neues Schuljahr an.');
	if (!SCHOOL_YEAR_CHECKS.some((c) => c.key === item) || !UUID.test(memberId)) {
		throw new FormError('Unbekannter Punkt.');
	}
	const [child] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, family.id)));
	if (!child) throw new FormError('Kind nicht gefunden.');
	const where = and(
		eq(schoolYearChecks.memberId, memberId),
		eq(schoolYearChecks.startsOn, year.startsOn),
		eq(schoolYearChecks.item, item)
	);
	const removed = await db.delete(schoolYearChecks).where(where).returning();
	if (!removed.length) {
		await db
			.insert(schoolYearChecks)
			.values({ memberId, familyId: family.id, startsOn: year.startsOn, item })
			.onConflictDoNothing();
	}
	publish(family.id, 'travel');
}

/** Am Abend, vier Wochen vor dem ersten Schultag: einmal an die Eltern */
export async function sendSchoolYearNotices(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone, state: families.state })
		.from(families)
		.where(and(isNull(families.disabledAt), isNotNull(families.state)));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const year = await schoolYearFor(family, todayFor(family, now));
		if (!year) continue;
		const [hasChild] = await db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.familyId, family.id), eq(members.role, 'child')))
			.limit(1);
		if (!hasChild) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `schoolyear:${year.startsOn}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		sent++;
		const [y, m, d] = year.startsOn.split('-').map(Number);
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'orga',
				title: '🎒 Neues Schuljahr in Sicht',
				body: `Erster Schultag ist am ${d}.${m}.${y}. Unter Stundenplan steht eine kurze Liste: Klasse und Plan, Schulweg, Mitbringregeln, Hort und Ticket.`,
				url: '/app/school#schuljahr',
				tag: `schoolyear-${year.startsOn}`
			}
		);
	}
	return sent;
}
