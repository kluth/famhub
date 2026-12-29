/**
 * Kurse & Mensa (P21c): speichern, Zeiten ab einem Tag ändern, Anmeldefrist als Frist,
 * Hinweis vor dem Block-Ende, Mensa-Tage, Guthaben und Bestelltag.
 */
import { and, asc, eq, isNull } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import { courses, families, members, mensaPlans, noticeLog, type Family } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError, raw, str } from './validation.js';
import { createDeadline, deleteDeadline } from './deadlines.js';
import { todayFor } from './today.js';
import { schoolHolidaysFor } from './holidays.js';
import { lessonsBetween } from './untis.js';
import {
	COURSE_BRING_MAX,
	COURSE_ICONS,
	COURSE_TITLE_MAX,
	MAX_COURSES,
	courseOn,
	coursesSpeech,
	endNotice,
	endsIn,
	splitDays,
	type CourseLike
} from '#lib/courses.js';
import {
	balanceLeft,
	lowBalanceText,
	mealsSince,
	mensaOn,
	orderDue,
	type MensaPlanLike
} from '#lib/mensa.js';
import { addDays } from '#lib/chores/schedule.js';
import { holidayName, schoolHolidayOn } from '#lib/holidays.js';
import { parseAmount } from '#lib/money.js';
import { hourIn, localTime } from '#lib/time.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

async function childOf(familyId: string, memberId: string) {
	if (!UUID.test(memberId)) throw new FormError('Bitte ein Kind wählen.');
	const [m] = await db
		.select({ id: members.id, displayName: members.displayName, role: members.role })
		.from(members)
		.where(and(eq(members.familyId, familyId), eq(members.id, memberId)));
	if (!m || m.role !== 'child') throw new FormError('Bitte ein Kind wählen.');
	return m;
}

// ── Kurse ────────────────────────────────────────────────────────────────

export function listCourses(familyId: string) {
	return db
		.select()
		.from(courses)
		.where(eq(courses.familyId, familyId))
		.orderBy(asc(courses.weekday), asc(courses.start), asc(courses.fromDay));
}

function dayField(form: FormData, name: string, label: string, required = false) {
	const v = raw(form, name).trim();
	if (!v && !required) return null;
	if (!DAY.test(v)) throw new FormError(`Bitte ${label} angeben.`, name);
	return v;
}

function timeField(form: FormData, name: string, label: string) {
	const v = raw(form, name).trim();
	if (!HM.test(v)) throw new FormError(`Bitte ${label} wie 15:00 angeben.`, name);
	return v;
}

export function parseCourseForm(form: FormData, today: string) {
	const title = str(form, 'title', { label: 'Kurs', max: COURSE_TITLE_MAX });
	const icon = raw(form, 'icon');
	const weekday = Number(raw(form, 'weekday'));
	if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
		throw new FormError('Bitte einen Wochentag wählen.', 'weekday');
	}
	const start = timeField(form, 'start', 'den Beginn');
	const end = timeField(form, 'end', 'das Ende');
	if (end <= start) throw new FormError('Das Ende muss nach dem Beginn liegen.', 'end');
	const fromDay = dayField(form, 'fromDay', 'den ersten Termin') ?? today;
	const untilDay = dayField(form, 'untilDay', 'das Ende des Blocks');
	if (untilDay && untilDay < fromDay) {
		throw new FormError('Der Block endet vor dem ersten Termin.', 'untilDay');
	}
	const place = raw(form, 'place').trim().slice(0, 80) || null;
	const bring = raw(form, 'bring').trim().slice(0, COURSE_BRING_MAX) || null;
	return {
		memberId: raw(form, 'memberId'),
		title,
		icon: COURSE_ICONS.includes(icon) ? icon : COURSE_ICONS[0],
		weekday,
		start,
		end,
		place,
		fromDay,
		untilDay,
		signupBy: dayField(form, 'signupBy', 'die Anmeldefrist'),
		bring
	};
}

/** Anmeldefrist als Frist im Fristenwächter (neu anlegen, ersetzen oder entfernen) */
async function syncSignup(
	familyId: string,
	course: { id: string; title: string; icon: string; memberId: string; signupBy: string | null },
	oldDeadline: string | null,
	child: string
) {
	if (oldDeadline) await deleteDeadline(familyId, oldDeadline);
	let deadlineId: string | null = null;
	if (course.signupBy) {
		deadlineId = await createDeadline(familyId, {
			title: `Anmeldung ${course.title} (${child})`,
			icon: course.icon,
			due: course.signupBy,
			memberId: course.memberId,
			note: 'Aus „Kurse & Mensa“',
			leadDays: [7, 1],
			repeatMonths: null
		});
	}
	await db.update(courses).set({ deadlineId }).where(eq(courses.id, course.id));
}

export async function saveCourse(family: Pick<Family, 'id' | 'timezone'>, form: FormData) {
	const input = parseCourseForm(form, todayFor(family));
	const child = await childOf(family.id, input.memberId);
	const id = raw(form, 'id');
	if (id) {
		if (!UUID.test(id)) throw new FormError('Kurs nicht gefunden.');
		const [old] = await db
			.select()
			.from(courses)
			.where(and(eq(courses.id, id), eq(courses.familyId, family.id)));
		if (!old) throw new FormError('Kurs nicht gefunden.');
		await db.update(courses).set(input).where(eq(courses.id, id));
		if (old.signupBy !== input.signupBy || old.title !== input.title) {
			await syncSignup(family.id, { id, ...input }, old.deadlineId, child.displayName);
		}
	} else {
		const all = await listCourses(family.id);
		if (all.length >= MAX_COURSES)
			throw new FormError('Es sind schon sehr viele Kurse eingetragen.');
		const [row] = await db
			.insert(courses)
			.values({ familyId: family.id, ...input })
			.returning({ id: courses.id });
		if (input.signupBy)
			await syncSignup(family.id, { id: row.id, ...input }, null, child.displayName);
	}
	publish(family.id, 'morning');
}

/** Neue Zeiten ab einem Tag: alter Kurs endet am Vortag, ein neuer übernimmt den Rest */
export async function changeCourseTimes(family: Pick<Family, 'id' | 'timezone'>, form: FormData) {
	const id = raw(form, 'id');
	if (!UUID.test(id)) throw new FormError('Kurs nicht gefunden.');
	const [old] = await db
		.select()
		.from(courses)
		.where(and(eq(courses.id, id), eq(courses.familyId, family.id)));
	if (!old) throw new FormError('Kurs nicht gefunden.');
	const from = dayField(form, 'from', 'den Tag der Änderung', true) ?? '';
	const start = timeField(form, 'start', 'den Beginn');
	const end = timeField(form, 'end', 'das Ende');
	if (end <= start) throw new FormError('Das Ende muss nach dem Beginn liegen.', 'end');
	const weekday = Number(raw(form, 'weekday') || old.weekday);
	if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
		throw new FormError('Bitte einen Wochentag wählen.', 'weekday');
	}
	const split = splitDays(old, from);
	if (!split) {
		// Ab dem ersten Termin: einfach ändern
		if (from <= old.fromDay) {
			await db.update(courses).set({ start, end, weekday }).where(eq(courses.id, id));
			publish(family.id, 'morning');
			return;
		}
		throw new FormError('Der Tag liegt nach dem Ende des Kurses.', 'from');
	}
	await db.update(courses).set({ untilDay: split.oldUntil }).where(eq(courses.id, id));
	await db.insert(courses).values({
		familyId: family.id,
		memberId: old.memberId,
		title: old.title,
		icon: old.icon,
		weekday,
		start,
		end,
		place: old.place,
		fromDay: split.newFrom,
		untilDay: split.newUntil,
		signupBy: null,
		bring: old.bring
	});
	publish(family.id, 'morning');
}

export async function deleteCourse(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	const [row] = await db
		.delete(courses)
		.where(and(eq(courses.id, id), eq(courses.familyId, familyId)))
		.returning({ deadlineId: courses.deadlineId });
	if (row?.deadlineId) await deleteDeadline(familyId, row.deadlineId);
	publish(familyId, 'morning');
}

/** Kurse eines Tages je Kind (für die Mitbringliste) */
export function coursesOn(list: CourseLike[], memberId: string, day: string) {
	return list.filter((c) => c.memberId === memberId && courseOn(c, day));
}

export async function coursesVoice(
	family: Pick<Family, 'id' | 'timezone'>,
	memberId: string | null
) {
	const [list, people] = await Promise.all([
		listCourses(family.id),
		db
			.select({ id: members.id, displayName: members.displayName })
			.from(members)
			.where(eq(members.familyId, family.id))
	]);
	const mine = list.filter((c) => !memberId || c.memberId === memberId);
	return coursesSpeech(
		mine.map((course) => ({
			child: people.find((p) => p.id === course.memberId)?.displayName ?? '',
			course
		})),
		todayFor(family)
	);
}

// ── Mensa ───────────────────────────────────────────────────────────────

export function listMensa(familyId: string) {
	return db.select().from(mensaPlans).where(eq(mensaPlans.familyId, familyId));
}

export async function saveMensa(family: Pick<Family, 'id' | 'timezone'>, form: FormData) {
	const child = await childOf(family.id, raw(form, 'memberId'));
	const weekdays = form
		.getAll('weekday')
		.map(Number)
		.filter((d) => Number.isInteger(d) && d >= 1 && d <= 5);
	const price = raw(form, 'price').trim() ? parseAmount(raw(form, 'price')) : 0;
	if (price === null || price < 0 || price > 2000) {
		throw new FormError('Bitte den Preis pro Essen wie 4,50 angeben.', 'price');
	}
	const orderWeekday = Number(raw(form, 'orderWeekday')) || null;
	if (orderWeekday !== null && (orderWeekday < 1 || orderWeekday > 7)) {
		throw new FormError('Bitte einen Bestelltag wählen.', 'orderWeekday');
	}
	const orderTime = raw(form, 'orderTime').trim() || null;
	if (orderTime && !HM.test(orderTime)) {
		throw new FormError('Bitte die Bestellzeit wie 12:00 angeben.', 'orderTime');
	}
	const lowMeals = Number(raw(form, 'lowMeals') || '3');
	if (!Number.isInteger(lowMeals) || lowMeals < 0 || lowMeals > 20) {
		throw new FormError('Warnen bei 0 bis 20 Essen.', 'lowMeals');
	}
	const values = {
		weekdays,
		fromTimetable: form.has('fromTimetable'),
		priceCents: price,
		lowMeals,
		orderWeekday,
		orderTime,
		updatedAt: new Date()
	};
	await db
		.insert(mensaPlans)
		.values({ familyId: family.id, memberId: child.id, ...values })
		.onConflictDoUpdate({ target: mensaPlans.memberId, set: values });
	publish(family.id, 'morning');
}

/** „Guthaben aufgeladen“: neuer Stand ab heute */
export async function setMensaBalance(family: Pick<Family, 'id' | 'timezone'>, form: FormData) {
	const child = await childOf(family.id, raw(form, 'memberId'));
	const cents = parseAmount(raw(form, 'balance'));
	if (cents === null || cents < 0 || cents > 100_000) {
		throw new FormError('Bitte das Guthaben wie 25,00 angeben.', 'balance');
	}
	const today = todayFor(family);
	const updated = await db
		.update(mensaPlans)
		.set({ balanceCents: cents, balanceDay: today, updatedAt: new Date() })
		.where(and(eq(mensaPlans.memberId, child.id), eq(mensaPlans.familyId, family.id)))
		.returning({ id: mensaPlans.memberId });
	if (!updated.length) throw new FormError('Erst die Mensa-Tage speichern.');
}

/**
 * Mensa-Tage für alle Kinder in [from, to]: je Tag die Kinder, die mittags in der Mensa essen.
 * Ferien und Feiertage zählen nicht; mit Stundenplan entscheidet das Ende der letzten Stunde.
 */
export async function mensaDays(
	family: Pick<Family, 'id' | 'state'>,
	plans: MensaPlanLike[],
	from: string,
	to: string
): Promise<Map<string, string[]>> {
	const out = new Map<string, string[]>();
	if (!plans.length || to < from) return out;
	const [school, lessons] = await Promise.all([
		schoolHolidaysFor(family.state),
		plans.some((p) => p.fromTimetable) ? lessonsBetween(family.id, from, to) : Promise.resolve([])
	]);
	for (let d = from; d <= to; d = addDays(d, 1)) {
		const free = !!holidayName(d, family.state) || !!schoolHolidayOn(d, school);
		const ids: string[] = [];
		for (const p of plans) {
			const ends = lessons
				.filter((l) => l.memberId === p.memberId && l.day === d && l.status !== 'cancelled')
				.map((l) => l.end)
				.sort();
			if (mensaOn(p, d, ends.at(-1) ?? null, free)) ids.push(p.memberId);
		}
		if (ids.length) out.set(d, ids);
	}
	return out;
}

/** Guthaben je Kind (Cent, Essen) heute */
export async function mensaBalances(family: Pick<Family, 'id' | 'state' | 'timezone'>) {
	const plans = await listMensa(family.id);
	const today = todayFor(family);
	const out = new Map<string, { cents: number; meals: number | null; low: boolean }>();
	const withBalance = plans.filter((p) => p.balanceDay && p.balanceCents !== null);
	if (!withBalance.length) return out;
	const from = withBalance.map((p) => p.balanceDay ?? today).sort()[0];
	const days = await mensaDays(family, withBalance, from, addDays(today, -1));
	for (const p of withBalance) {
		const meals = mealsSince(p, today, (d) => !!days.get(d)?.includes(p.memberId));
		const left = balanceLeft(p, meals);
		if (left)
			out.set(p.memberId, { ...left, low: left.meals !== null && left.meals <= p.lowMeals });
	}
	return out;
}

/** Bestelltag und knappes Guthaben – je einmal (Bestellung pro Tag, Guthaben pro Aufladung) */
export async function sendMensaNotices(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone, state: families.state })
		.from(families)
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < 7) continue;
		const plans = await listMensa(family.id);
		if (!plans.length) continue;
		const today = todayFor(family, now);
		const time = localTime(now, family.timezone);
		const people = await db
			.select({ id: members.id, displayName: members.displayName })
			.from(members)
			.where(eq(members.familyId, family.id));
		const name = (id: string) => people.find((p) => p.id === id)?.displayName ?? '';
		const due = plans.filter((p) => orderDue(p, today, time));
		if (due.length && (await claim(family.id, `mensa-order:${today}`))) {
			sent++;
			const until = due[0].orderTime ? ` bis ${due[0].orderTime} Uhr` : '';
			notify(
				{ familyId: family.id, onlyParents: true },
				{
					kind: 'orga',
					title: `🍽️ Heute${until} Mensa bestellen`,
					body: `Für nächste Woche: ${due.map((p) => name(p.memberId)).join(', ')}.`,
					url: '/app/kurse',
					tag: `mensa-order-${today}`
				}
			);
		}
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const balances = await mensaBalances(family);
		for (const p of plans) {
			const b = balances.get(p.memberId);
			if (!b?.low || !(await claim(family.id, `mensa-low:${p.memberId}:${p.balanceDay}`))) continue;
			sent++;
			notify(
				{ familyId: family.id, onlyParents: true },
				{
					kind: 'orga',
					title: '🍽️ Mensa-Guthaben knapp',
					body: lowBalanceText(name(p.memberId), b),
					url: '/app/kurse',
					tag: `mensa-low-${p.memberId}`
				}
			);
		}
	}
	return sent;
}

async function claim(familyId: string, key: string) {
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId, key })
		.onConflictDoNothing()
		.returning();
	return !!fresh;
}

/** Zwei Wochen vor dem Block-Ende: „Schwimmkurs (Ben) endet am 22.3. – weiter anmelden?“ */
export async function sendCourseNotices(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const today = todayFor(family, now);
		const all = await listCourses(family.id);
		// Läuft danach schon ein Folgekurs (neue Zeiten)? Dann nicht fragen
		const ending = all.filter(
			(c) =>
				endsIn(c, today) !== null &&
				!all.some(
					(n) =>
						n.id !== c.id &&
						n.memberId === c.memberId &&
						n.title === c.title &&
						n.fromDay > (c.untilDay ?? '')
				)
		);
		if (!ending.length) continue;
		const people = await db
			.select({ id: members.id, displayName: members.displayName })
			.from(members)
			.where(eq(members.familyId, family.id));
		for (const c of ending) {
			if (!(await claim(family.id, `course-end:${c.id}:${c.untilDay}`))) continue;
			sent++;
			const child = people.find((p) => p.id === c.memberId)?.displayName ?? '';
			notify(
				{ familyId: family.id, onlyParents: true },
				{ kind: 'orga', ...endNotice(c, child, today), url: '/app/kurse', tag: `course-${c.id}` }
			);
		}
	}
	return sent;
}
