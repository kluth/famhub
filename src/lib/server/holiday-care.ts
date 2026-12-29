/**
 * Ferienbetreuung (P7): Plan je Kind und Ferientag, Warnung vor Lücken und ein Link, über den
 * Oma oder die Nachbarin offene Tage ohne Konto übernehmen kann.
 */
import { randomBytes } from 'node:crypto';
import { and, asc, eq, gt, gte, inArray, isNotNull, isNull, lte } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import {
	careRequests,
	families,
	holidayCare,
	members,
	noticeLog,
	type Family
} from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import { listAbsences } from './escort.js';
import { schoolHolidaysFor } from './holidays.js';
import { addDays } from '#lib/chores/schedule.js';
import { hourIn } from '#lib/time.js';
import {
	CARE_KINDS,
	GAP_WARN_DAYS,
	MAX_REQUEST_DAYS,
	careDayLabel,
	careDays,
	careGaps,
	gapNotice,
	upcomingGaps,
	type CareEntry
} from '#lib/holiday-care.js';
import type { SchoolHoliday } from '#lib/holidays.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Kinder ohne Urlaubs-Abwesenheit an dem Tag – Urlaub zählt als „geregelt“ */
async function awayEntries(familyId: string, from: string, to: string): Promise<CareEntry[]> {
	const rows = await listAbsences(familyId, from, to);
	const out: CareEntry[] = [];
	for (const a of rows.filter((r) => r.reason === 'vacation')) {
		for (let d = a.fromDay < from ? from : a.fromDay; d <= a.toDay && d <= to; d = addDays(d, 1)) {
			out.push({ childId: a.memberId, day: d });
		}
	}
	return out;
}

function entriesBetween(familyId: string, from: string, to: string) {
	return db
		.select()
		.from(holidayCare)
		.where(
			and(eq(holidayCare.familyId, familyId), gte(holidayCare.day, from), lte(holidayCare.day, to))
		);
}

/** Der Plan für einen Ferienblock */
export async function carePlan(family: Pick<Family, 'id' | 'state'>, holiday: SchoolHoliday) {
	const days = careDays([holiday], holiday.start, holiday.end, family.state);
	const [people, entries, away, requests] = await Promise.all([
		// Feste Reihenfolge, sonst tauschen die Spalten der Kinder zwischen zwei Aufrufen
		db
			.select()
			.from(members)
			.where(eq(members.familyId, family.id))
			.orderBy(asc(members.createdAt), asc(members.id)),
		entriesBetween(family.id, holiday.start, holiday.end),
		awayEntries(family.id, holiday.start, holiday.end),
		db
			.select()
			.from(careRequests)
			.where(and(eq(careRequests.familyId, family.id), gt(careRequests.expiresAt, new Date())))
	]);
	const children = people.filter((p) => p.role === 'child');
	return {
		days,
		children,
		caregivers: people.filter((p) => p.role !== 'child'),
		entries,
		away,
		gaps: careGaps(
			days,
			children.map((c) => c.id),
			entries,
			away
		),
		requests: requests.filter((r) => r.days.some((d) => d >= holiday.start && d <= holiday.end))
	};
}

/** Einen Tag einteilen: „member:<id>“, eine Art aus CARE_KINDS oder leer (wieder offen) */
export async function setCare(familyId: string, form: FormData) {
	const childId = raw(form, 'childId');
	const day = raw(form, 'day');
	const value = raw(form, 'value');
	if (!UUID.test(childId) || !DAY_RE.test(day)) throw new FormError('Tag oder Kind fehlt.');
	const [child] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, childId), eq(members.familyId, familyId), eq(members.role, 'child')));
	if (!child) throw new FormError('Kind nicht gefunden.');
	await db
		.delete(holidayCare)
		.where(and(eq(holidayCare.childId, childId), eq(holidayCare.day, day)));
	if (value) {
		let caregiverId: string | null = null;
		let kind: string | null = null;
		let name: string | null = null;
		if (value.startsWith('member:')) {
			const id = value.slice(7);
			const [m] = UUID.test(id)
				? await db
						.select({ id: members.id, role: members.role })
						.from(members)
						.where(and(eq(members.id, id), eq(members.familyId, familyId)))
				: [];
			if (!m || m.role === 'child') throw new FormError('Diese Person gibt es nicht.');
			caregiverId = m.id;
		} else if (value in CARE_KINDS) {
			kind = value;
			if (value === 'other')
				name = str(form, 'name', { label: 'Wer', max: 40, optional: true }) || null;
		} else throw new FormError('Bitte aus der Liste wählen.');
		await db.insert(holidayCare).values({ familyId, childId, day, caregiverId, kind, name });
	}
	publish(familyId, 'calendar');
}

/** Anfrage-Link anlegen: an wen, für welche Tage und Kinder */
export async function newCareRequest(
	family: Pick<Family, 'id' | 'state'>,
	holiday: SchoolHoliday,
	form: FormData,
	createdBy: string
) {
	const name = str(form, 'name', { label: 'An wen', max: 40 });
	const plan = await carePlan(family, holiday);
	const days = plan.gaps.map((g) => g.day).slice(0, MAX_REQUEST_DAYS);
	if (!days.length) throw new FormError('In diesen Ferien ist nichts mehr offen.');
	const childIds = [...new Set(plan.gaps.flatMap((g) => g.childIds))];
	const token = randomBytes(18).toString('base64url');
	await db.insert(careRequests).values({
		familyId: family.id,
		token,
		name,
		days,
		childIds,
		createdBy,
		expiresAt: new Date(`${addDays(days[days.length - 1], 1)}T23:59:59Z`)
	});
	return token;
}

export async function stopCareRequest(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(careRequests)
		.where(and(eq(careRequests.id, id), eq(careRequests.familyId, familyId)));
}

/** Für die Seite hinter dem Link: nur Vornamen und die noch offenen Tage */
export async function careRequestByToken(token: string) {
	if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
	const [request] = await db
		.select()
		.from(careRequests)
		.where(and(eq(careRequests.token, token), gt(careRequests.expiresAt, new Date())));
	if (!request) return null;
	const [family] = await db
		.select({ id: families.id, name: families.name, timezone: families.timezone })
		.from(families)
		.where(eq(families.id, request.familyId));
	const today = todayFor(family);
	const from = request.days[0] ?? today;
	const to = request.days[request.days.length - 1] ?? today;
	const [children, entries, away] = await Promise.all([
		request.childIds.length
			? db
					.select({ id: members.id, displayName: members.displayName, avatar: members.avatar })
					.from(members)
					.where(and(inArray(members.id, request.childIds), eq(members.familyId, family.id)))
			: [],
		entriesBetween(family.id, from, to),
		awayEntries(family.id, from, to)
	]);
	const days = request.days.filter((d) => d >= today);
	const gaps = careGaps(
		days,
		children.map((c) => c.id),
		entries,
		away
	);
	const mine = entries.filter((e) => e.requestId === request.id);
	return { request, family, children, gaps, mine };
}

/** „Ich übernehme“: nur offene Tage der Anfrage, die Eltern bekommen Bescheid */
export async function acceptCare(token: string, picks: string[]) {
	const found = await careRequestByToken(token);
	if (!found) throw new FormError('Diesen Link gibt es nicht (mehr).');
	const open = new Set(found.gaps.flatMap((g) => g.childIds.map((c) => `${c}|${g.day}`)));
	const chosen = picks.filter((p) => open.has(p)).slice(0, MAX_REQUEST_DAYS * 4);
	if (!chosen.length) throw new FormError('Bitte mindestens einen offenen Tag ankreuzen.');
	const rows = await db
		.insert(holidayCare)
		.values(
			chosen.map((p) => {
				const [childId, day] = p.split('|');
				return {
					familyId: found.family.id,
					childId,
					day,
					kind: 'other',
					name: found.request.name,
					requestId: found.request.id
				};
			})
		)
		.onConflictDoNothing()
		.returning({ day: holidayCare.day, childId: holidayCare.childId });
	if (rows.length) {
		const names = new Map(found.children.map((c) => [c.id, c.displayName]));
		const days = [...new Set(rows.map((r) => r.day))].sort();
		notify(
			{ familyId: found.family.id, onlyParents: true },
			{
				kind: 'orga',
				title: `🏖️ ${found.request.name} übernimmt`,
				body: days
					.slice(0, 6)
					.map(
						(d) =>
							`${careDayLabel(d)} ${rows
								.filter((r) => r.day === d)
								.map((r) => names.get(r.childId))
								.join(', ')}`
					)
					.join(' · '),
				url: '/app/care',
				tag: `care-${found.request.id}`
			}
		);
		publish(found.family.id, 'calendar');
	}
	return rows.length;
}

/** Wer passt heute auf? (für Tablet und Morgen) */
export async function careOn(familyId: string, day: string) {
	return db
		.select()
		.from(holidayCare)
		.where(and(eq(holidayCare.familyId, familyId), eq(holidayCare.day, day)));
}

/** Am Abend: Lücken in den nächsten 7 Tagen – einmal je Ferienblock */
export async function sendCareGaps(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone, state: families.state })
		.from(families)
		.where(and(isNull(families.disabledAt), isNotNull(families.state)));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const today = todayFor(family, now);
		const holidays = (await schoolHolidaysFor(family.state)).filter(
			(h) => h.end > today && h.start <= addDays(today, GAP_WARN_DAYS)
		);
		for (const holiday of holidays) {
			const plan = await carePlan(family, holiday);
			const soon = upcomingGaps(plan.gaps, today);
			const notice = gapNotice(soon, new Map(plan.children.map((c) => [c.id, c.displayName])));
			if (!notice) continue;
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `care-gap:${holiday.start}` })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			sent++;
			notify(
				{ familyId: family.id, onlyParents: true },
				{ kind: 'orga', ...notice, url: '/app/care', tag: `care-gap-${holiday.start}` }
			);
		}
	}
	return sent;
}
