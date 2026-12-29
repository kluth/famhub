/**
 * Daten für die Abfragen per Sprache (P2). Die Formulierung steckt in #lib/voice/answers.
 */
import { and, asc, desc, eq, gt, isNull, lt, lte, max, ne } from 'drizzle-orm';
import { db } from '../db/index.js';
import {
	changeLog,
	deadlines,
	kidMessages,
	medicationDoses,
	medications,
	posts,
	recognitionLog,
	voiceMessages,
	type Family,
	type Member
} from '../db/schema.js';
import {
	freeChildren,
	holidayFreeMap,
	listAbsences,
	listEscortChanges,
	listEscortPlan
} from '../escort.js';
import { schoolHolidaysFor } from '../holidays.js';
import { lessonsBetween } from '../untis.js';
import { boards, listStops } from '../departures.js';
import { escortDay } from '#lib/escort.js';
import { addDays } from '#lib/chores/schedule.js';
import type { EscortLine, MedLine, WeekDay } from '#lib/voice/answers.js';
import { eventsForDays } from '../calendar.js';
import { pickupsBetween } from '../waste.js';
import { WASTE_TYPES } from '#lib/waste.js';
import { localDate, localTime } from '#lib/time.js';
import type { Viewer } from '#lib/calendar/filters.js';

export async function escortLines(
	family: Pick<Family, 'id' | 'state'>,
	members: Member[],
	day: string
): Promise<(EscortLine & { childId: string; escortId: string | null })[]> {
	const kids = members.filter((m) => m.role === 'child');
	const ids = kids.map((k) => k.id);
	const [plan, changes, absences, holidayFree, school] = await Promise.all([
		listEscortPlan(family.id),
		listEscortChanges(family.id, day, day),
		listAbsences(family.id, day, day),
		holidayFreeMap(family.id),
		schoolHolidaysFor(family.state)
	]);
	const free = freeChildren(day, family.state, school, holidayFree, ids, absences);
	const name = (id: string | null) => members.find((m) => m.id === id)?.displayName ?? null;
	return escortDay(ids, plan, changes, day, free).map((e) => ({
		childId: e.memberId,
		escortId: e.escortId,
		child: name(e.memberId) ?? '?',
		kind: e.kind,
		who: e.driver ?? name(e.escortId),
		time: e.time,
		status: e.status
	}));
}

export async function lessonsFor(familyId: string, memberId: string, day: string) {
	return (await lessonsBetween(familyId, day, day)).filter((l) => l.memberId === memberId);
}

/** Haltestellen der Person zuerst, dann die übrigen */
export async function departureBoards(familyId: string, memberId: string | null) {
	const stops = await listStops(familyId);
	const sorted = [...stops].sort(
		(a, b) =>
			Number(!!memberId && b.memberIds.includes(memberId)) -
			Number(!!memberId && a.memberIds.includes(memberId))
	);
	return boards(sorted.slice(0, 2), 3000);
}

export async function openDeadlines(familyId: string, members: Member[], today: string) {
	const rows = await db
		.select({ title: deadlines.title, due: deadlines.due, memberId: deadlines.memberId })
		.from(deadlines)
		.where(
			and(
				eq(deadlines.familyId, familyId),
				isNull(deadlines.doneAt),
				lte(deadlines.due, addDays(today, 60))
			)
		)
		.orderBy(asc(deadlines.due))
		.limit(20);
	return rows.map((r) => ({
		title: r.title,
		due: r.due,
		who: members.find((m) => m.id === r.memberId)?.displayName ?? null
	}));
}

export async function medLines(
	familyId: string,
	members: Member[],
	today: string
): Promise<MedLine[]> {
	const [meds, last] = await Promise.all([
		db.select().from(medications).where(eq(medications.familyId, familyId)),
		db
			.select({ id: medicationDoses.medicationId, at: max(medicationDoses.givenAt) })
			.from(medicationDoses)
			.where(eq(medicationDoses.familyId, familyId))
			.groupBy(medicationDoses.medicationId)
	]);
	return meds
		.filter((m) => !m.endOn || m.endOn >= addDays(today, -14))
		.map((m) => ({
			person: members.find((p) => p.id === m.memberId)?.displayName ?? '?',
			name: m.name,
			lastGiven: last.find((l) => l.id === m.id)?.at ?? null
		}));
}

const MISSED_MAX_MS = 3 * 86_400_000;

/** Seit wann war die Person nicht da? Letzte Erkennung vor mehr als 30 Minuten, höchstens 3 Tage. */
async function lastSeen(familyId: string, memberId: string, now: Date) {
	const [row] = await db
		.select({ at: recognitionLog.createdAt })
		.from(recognitionLog)
		.where(
			and(
				eq(recognitionLog.familyId, familyId),
				eq(recognitionLog.memberId, memberId),
				eq(recognitionLog.outcome, 'ok'),
				lt(recognitionLog.createdAt, new Date(now.getTime() - 30 * 60_000))
			)
		)
		.orderBy(desc(recognitionLog.createdAt))
		.limit(1);
	const floor = new Date(now.getTime() - MISSED_MAX_MS);
	const fallback = new Date(now.getTime() - 12 * 3_600_000);
	return row ? (row.at > floor ? row.at : floor) : fallback;
}

const count = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

/** Was ist seitdem passiert? Nachrichten, Zettel, Änderungen anderer – je ein kurzer Punkt. */
export async function missedItems(
	family: Pick<Family, 'id'>,
	who: Member,
	members: Member[],
	now = new Date()
) {
	const since = await lastSeen(family.id, who.id, now);
	const name = (id: string | null) => members.find((m) => m.id === id)?.displayName ?? null;
	const [voice, notes, changes, kidMsgs] = await Promise.all([
		db
			.select({ from: voiceMessages.fromMemberId, fromDevice: voiceMessages.fromDevice })
			.from(voiceMessages)
			.where(
				and(
					eq(voiceMessages.familyId, family.id),
					eq(voiceMessages.toMemberId, who.id),
					isNull(voiceMessages.listenedAt),
					gt(voiceMessages.createdAt, since)
				)
			),
		db
			.select({ id: posts.id, hiddenFrom: posts.hiddenFrom, privateTo: posts.privateTo })
			.from(posts)
			.where(and(eq(posts.familyId, family.id), gt(posts.createdAt, since))),
		db
			.select({ summary: changeLog.summary, memberId: changeLog.memberId })
			.from(changeLog)
			.where(
				and(
					eq(changeLog.familyId, family.id),
					gt(changeLog.at, since),
					ne(changeLog.memberId, who.id)
				)
			)
			.orderBy(desc(changeLog.at))
			.limit(20),
		who.role === 'child'
			? db
					.select({ from: kidMessages.fromMemberId })
					.from(kidMessages)
					.where(
						and(
							eq(kidMessages.toMemberId, who.id),
							isNull(kidMessages.readAt),
							gt(kidMessages.createdAt, since)
						)
					)
			: Promise.resolve([])
	]);
	const items: string[] = [];
	if (voice.length) {
		const from = [...new Set(voice.map((v) => name(v.from)).filter((n): n is string => !!n))];
		items.push(
			`${count(voice.length, 'eine Sprachnachricht', 'Sprachnachrichten')} für dich${from.length ? ` von ${from.join(' und ')}` : ''}`
		);
	}
	if (kidMsgs.length)
		items.push(
			count(kidMsgs.length, 'eine Nachricht unter „Für mich“', 'Nachrichten unter „Für mich“')
		);
	const visible = notes.filter(
		(n) => !n.hiddenFrom.includes(who.id) && (!n.privateTo || n.privateTo === who.id)
	);
	if (visible.length)
		items.push(
			count(visible.length, 'ein neuer Zettel an der Pinnwand', 'neue Zettel an der Pinnwand')
		);
	for (const c of changes.slice(0, 3)) {
		items.push(`${name(c.memberId) ?? 'jemand'}: ${c.summary}`);
	}
	if (changes.length > 3) items.push(`${changes.length - 3} weitere Änderungen`);
	return items;
}

/** Alles für das Wochenbriefing: Termine, Geburtstage, Müll, Fristen, Abwesenheiten, offene Dienste */
export async function weekDays(
	family: Family,
	members: Member[],
	viewer: Viewer,
	start: string,
	days: number
): Promise<WeekDay[]> {
	const end = addDays(start, days - 1);
	const [events, pickups, dues, away] = await Promise.all([
		eventsForDays(family, start, days, viewer),
		pickupsBetween(family.id, start, end).catch(() => []),
		openDeadlines(family.id, members, start),
		listAbsences(family.id, start, end)
	]);
	const name = (id: string | null) => members.find((m) => m.id === id)?.displayName ?? null;
	const out: WeekDay[] = [];
	for (let i = 0; i < days; i++) {
		const day = addDays(start, i);
		const notes: string[] = [];
		for (const m of members) {
			if (m.birthday && m.birthday.slice(5) === day.slice(5))
				notes.push(`${m.displayName} hat Geburtstag`);
		}
		for (const p of pickups.filter((x) => x.date === day)) {
			notes.push(p.label || WASTE_TYPES[p.type].label);
		}
		for (const d of dues.filter((x) => x.due === day)) notes.push(`Frist: ${d.title}`);
		for (const a of away.filter((x) => x.fromDay === day)) {
			const who = members.find((m) => m.id === a.memberId);
			if (who && who.role !== 'child') {
				notes.push(
					`${who.displayName} ist ${a.toDay > day ? `bis ${a.toDay.slice(8)}.${Number(a.toDay.slice(5, 7))}.` : 'heute'} weg`
				);
			}
		}
		const open = (await escortLines(family, members, day)).filter((l) => l.status === 'open');
		for (const l of open)
			notes.push(`${l.child} ${l.kind === 'bring' ? 'bringen' : 'abholen'} offen`);
		out.push({
			day,
			events: events
				.filter((e) =>
					e.allDay
						? (e.startDate ?? '') <= day && (e.endDate ?? '') > day
						: localDate(e.startAt, family.timezone) === day
				)
				.slice(0, 6)
				.map((e) => ({
					title:
						e.memberIds.length === 1 && name(e.memberIds[0])
							? `${e.title} (${name(e.memberIds[0])})`
							: e.title,
					time: e.allDay ? null : localTime(e.startAt, family.timezone)
				})),
			notes
		});
	}
	return out;
}

/** Montag der nächsten Woche, oder heute (sonntags: schon die neue Woche) */
export function weekStart(today: string, next: boolean): { start: string; days: number } {
	const [y, m, d] = today.split('-').map(Number);
	const wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
	if (next || wd === 6) return { start: addDays(today, 7 - wd), days: 7 };
	return { start: today, days: 7 - wd };
}
