import { mergeDuplicates } from '#lib/calendar/merge.js';
import { and, asc, eq, gt, gte, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	absences,
	calendars,
	eventSkips,
	eventTrash,
	events,
	families,
	googleAccounts,
	type Family
} from './db/schema.js';
import type { TrashedEvent } from '#lib/trash.js';
import { TRASH_DAYS } from '#lib/changes.js';
import { publish } from './events.js';
import { listFilters } from './calendar-filters.js';
import { pushSoon } from './calendar-sync.js';
import { FormError, raw } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { localDate, startOfLocalDay, zonedToUtc } from '#lib/time.js';
import { canSee } from '#lib/presence.js';
import {
	filterApplies,
	isVisible,
	privateOwner,
	type CalendarFilter,
	type Viewer
} from '#lib/calendar/filters.js';

const UUID = /^[0-9a-f-]{36}$/i;

/** Wem gehört ein Kalender? Wer das Google-Konto verbunden hat, sonst die zugeordnete Person. */
export const calendarOwner = sql<
	string | null
>`coalesce(${googleAccounts.memberId}, ${calendars.memberId})`;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Jede Familie hat einen lokalen Kalender – auch ganz ohne Google. */
export async function ensureLocalCalendar(familyId: string) {
	const [local] = await db
		.select()
		.from(calendars)
		.where(
			and(eq(calendars.familyId, familyId), isNull(calendars.accountId), isNull(calendars.icsUrl))
		);
	if (local) return local;
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(calendars)
		.where(and(eq(calendars.familyId, familyId), eq(calendars.isDefault, true)));
	const [created] = await db
		.insert(calendars)
		.values({ familyId, name: 'Familie', color: '#0d9488', isDefault: count === 0 })
		.returning();
	return created;
}

export async function listCalendars(familyId: string) {
	await ensureLocalCalendar(familyId);
	return db
		.select({
			id: calendars.id,
			name: calendars.name,
			color: calendars.color,
			memberId: calendars.memberId,
			syncEnabled: calendars.syncEnabled,
			writable: calendars.writable,
			isDefault: calendars.isDefault,
			accountId: calendars.accountId,
			accountEmail: googleAccounts.email,
			isFeed: sql<boolean>`${calendars.icsUrl} is not null`
		})
		.from(calendars)
		.leftJoin(googleAccounts, eq(googleAccounts.id, calendars.accountId))
		.where(eq(calendars.familyId, familyId))
		.orderBy(sql`${calendars.accountId} is not null`, asc(calendars.name));
}

export type CalendarInfo = Awaited<ReturnType<typeof listCalendars>>[number];

/**
 * Termine, die sich mit [from, to) überschneiden.
 * Mit `viewer` fehlen ausgeblendete Termine (Tablet bzw. „nur für …“ eine andere Person).
 * `onlyFor` nennt die Person, der ein Termin vorbehalten ist.
 */
export async function listEvents(familyId: string, from: Date, to: Date, viewer?: Viewer) {
	const [rows, filters] = await Promise.all([
		queryEvents(familyId, from, to),
		listFilters(familyId)
	]);
	const away = await awayFor(familyId, rows, from, to);
	// Derselbe Termin in mehreren Kalendern erscheint nur einmal (mit allen Beteiligten)
	const visible = rows.flatMap(({ ownerId, ...event }) => {
		const target = { title: event.title, ownerId };
		if (viewer && (!isVisible(target, filters, viewer) || !canSee(event, viewer))) return [];
		return [
			{
				...event,
				onlyFor: event.privateTo ?? privateOwner(target, filters),
				away: away.get(event.id) ?? []
			}
		];
	});
	return mergeDuplicates(visible);
}

/**
 * Wer fällt bei welchem Termin aus? Einzeln abgesagt („geht heute nicht zum Schwimmen“)
 * oder an dem Tag krank/verreist eingetragen. Nur Beteiligte des Termins zählen.
 */
async function awayFor(
	familyId: string,
	rows: {
		id: string;
		memberIds: string[];
		allDay: boolean;
		startDate: string | null;
		startAt: Date;
	}[],
	from: Date,
	to: Date
): Promise<Map<string, string[]>> {
	const out = new Map<string, string[]>();
	const withPeople = rows.filter((r) => r.memberIds.length);
	if (withPeople.length === 0) return out;
	const [fam] = await db
		.select({ timezone: families.timezone })
		.from(families)
		.where(eq(families.id, familyId));
	const tz = fam?.timezone ?? 'Europe/Berlin';
	const [skips, away] = await Promise.all([
		db
			.select({ eventId: eventSkips.eventId, memberId: eventSkips.memberId })
			.from(eventSkips)
			.where(
				and(
					eq(eventSkips.familyId, familyId),
					inArray(
						eventSkips.eventId,
						withPeople.map((r) => r.id)
					)
				)
			),
		db
			.select({
				memberId: absences.memberId,
				fromDay: absences.fromDay,
				toDay: absences.toDay
			})
			.from(absences)
			.where(
				and(
					eq(absences.familyId, familyId),
					lte(absences.fromDay, localDate(to, tz)),
					gte(absences.toDay, localDate(new Date(from.getTime() - 86_400_000), tz))
				)
			)
	]);
	for (const r of withPeople) {
		const day = r.allDay && r.startDate ? r.startDate : localDate(r.startAt, tz);
		const ids = r.memberIds.filter(
			(id) =>
				skips.some((s) => s.eventId === r.id && s.memberId === id) ||
				away.some((a) => a.memberId === id && a.fromDay <= day && a.toDay >= day)
		);
		if (ids.length) out.set(r.id, ids);
	}
	return out;
}

/** „Lina geht heute nicht zum Schwimmen“ – oder doch wieder (`skip` = false) */
export async function skipEvent(opts: {
	familyId: string;
	eventId: string;
	memberId: string;
	skip: boolean;
	actorId: string | null;
}) {
	const [row] = await db
		.select({ memberIds: events.memberIds })
		.from(events)
		.where(and(eq(events.id, opts.eventId), eq(events.familyId, opts.familyId)));
	if (!row) throw new FormError('Termin nicht gefunden.');
	if (!row.memberIds.includes(opts.memberId)) {
		throw new FormError('Diese Person ist bei dem Termin nicht eingetragen.');
	}
	if (opts.skip) {
		await db
			.insert(eventSkips)
			.values({
				eventId: opts.eventId,
				memberId: opts.memberId,
				familyId: opts.familyId,
				createdBy: opts.actorId
			})
			.onConflictDoNothing();
	} else {
		await db
			.delete(eventSkips)
			.where(and(eq(eventSkips.eventId, opts.eventId), eq(eventSkips.memberId, opts.memberId)));
	}
	publish(opts.familyId, 'calendar');
}

/** Vorschau für Regeln: wie viele Termine der nächsten Wochen trifft jede, mit Beispielen? */
export async function filterPreview(familyId: string, rules: CalendarFilter[], days = 60) {
	const from = new Date();
	const rows = await queryEvents(familyId, from, new Date(from.getTime() + days * 86_400_000));
	return rules.map((rule) => {
		const hits = rows.filter((e) => filterApplies(rule, { title: e.title, ownerId: e.ownerId }));
		return { count: hits.length, examples: [...new Set(hits.map((e) => e.title))].slice(0, 3) };
	});
}

function queryEvents(familyId: string, from: Date, to: Date) {
	return db
		.select({
			id: events.id,
			calendarId: events.calendarId,
			title: events.title,
			location: events.location,
			description: events.description,
			allDay: events.allDay,
			startDate: events.startDate,
			endDate: events.endDate,
			startAt: events.startAt,
			endAt: events.endAt,
			memberIds: events.memberIds,
			hiddenFrom: events.hiddenFrom,
			privateTo: events.privateTo,
			recurring: events.recurring,
			pending: events.dirty,
			calendarColor: calendars.color,
			calendarMemberId: calendars.memberId,
			writable: calendars.writable,
			ownerId: calendarOwner
		})
		.from(events)
		.innerJoin(calendars, eq(calendars.id, events.calendarId))
		.leftJoin(googleAccounts, eq(googleAccounts.id, calendars.accountId))
		.where(
			and(
				eq(events.familyId, familyId),
				eq(calendars.syncEnabled, true),
				isNull(events.deletedAt),
				lt(events.startAt, to),
				gt(events.endAt, from)
			)
		)
		.orderBy(asc(events.allDay), asc(events.startAt), asc(events.title));
}

export type EventItem = Awaited<ReturnType<typeof listEvents>>[number];

/** Ein Termin; mit `viewer` nur, wenn er für diesen Betrachter nicht ausgeblendet ist. */
export async function getEvent(familyId: string, id: string, viewer?: Viewer) {
	if (!UUID.test(id)) return null;
	const [row] = await db
		.select({ event: events, calendar: calendars, ownerId: calendarOwner })
		.from(events)
		.innerJoin(calendars, eq(calendars.id, events.calendarId))
		.leftJoin(googleAccounts, eq(googleAccounts.id, calendars.accountId))
		.where(and(eq(events.id, id), eq(events.familyId, familyId), isNull(events.deletedAt)));
	if (!row) return null;
	if (viewer) {
		const filters = await listFilters(familyId);
		if (!isVisible({ title: row.event.title, ownerId: row.ownerId }, filters, viewer)) return null;
		if (!canSee(row.event, viewer)) return null;
	}
	const [away, skips] = await Promise.all([
		awayFor(familyId, [row.event], row.event.startAt, row.event.endAt),
		db
			.select({ memberId: eventSkips.memberId })
			.from(eventSkips)
			.where(eq(eventSkips.eventId, row.event.id))
	]);
	return {
		event: row.event,
		calendar: row.calendar,
		away: away.get(row.event.id) ?? [],
		skipped: skips.map((s) => s.memberId)
	};
}

export type EventInput = {
	calendarId: string;
	title: string;
	location: string | null;
	description: string | null;
	allDay: boolean;
	startDate: string | null;
	endDate: string | null;
	startAt: Date;
	endAt: Date;
	memberIds: string[];
	/** Geheim vor diesen Personen */
	hiddenFrom?: string[];
	/** Nur für diese Person */
	privateTo?: string | null;
};

/** Formular → Termin. Uhrzeiten gelten in der Zeitzone der Familie. */
export function parseEventForm(
	form: FormData,
	timeZone: string,
	ctx: { calendarIds: string[]; memberIds: string[] }
): EventInput {
	const title = raw(form, 'title').trim();
	if (!title || title.length > 120) {
		throw new FormError('Bitte einen Titel (max. 120 Zeichen) angeben.', 'title');
	}
	const calendarId = raw(form, 'calendarId');
	if (!ctx.calendarIds.includes(calendarId)) throw new FormError('Bitte einen Kalender wählen.');
	const date = raw(form, 'date');
	if (!DATE.test(date)) throw new FormError('Bitte ein Datum angeben.', 'date');
	const allDay = raw(form, 'allDay') === 'on' || raw(form, 'allDay') === 'true';
	const memberIds = [...new Set(form.getAll('memberIds').map(String))].filter((id) =>
		ctx.memberIds.includes(id)
	);
	const location = raw(form, 'location').trim().slice(0, 300) || null;
	const description = raw(form, 'description').trim().slice(0, 4000) || null;

	if (allDay) {
		const lastDay = raw(form, 'endDate') || date;
		if (!DATE.test(lastDay) || lastDay < date) {
			throw new FormError('Das Ende liegt vor dem Beginn.', 'endDate');
		}
		const endDate = addDays(lastDay, 1);
		return {
			calendarId,
			title,
			location,
			description,
			allDay: true,
			startDate: date,
			endDate,
			startAt: startOfLocalDay(date, timeZone),
			endAt: startOfLocalDay(endDate, timeZone),
			memberIds
		};
	}

	const startTime = raw(form, 'startTime');
	const endTime = raw(form, 'endTime');
	if (!TIME.test(startTime)) throw new FormError('Bitte eine Uhrzeit angeben.', 'startTime');
	const startAt = zonedToUtc(date, startTime, timeZone);
	let endAt = TIME.test(endTime)
		? zonedToUtc(date, endTime, timeZone)
		: new Date(startAt.getTime() + 60 * 60_000);
	// Ende vor Beginn: über Mitternacht
	if (endAt <= startAt) endAt = zonedToUtc(addDays(date, 1), endTime, timeZone);
	return {
		calendarId,
		title,
		location,
		description,
		allDay: false,
		startDate: null,
		endDate: null,
		startAt,
		endAt,
		memberIds
	};
}

async function writableCalendar(familyId: string, calendarId: string) {
	const [cal] = await db
		.select()
		.from(calendars)
		.where(and(eq(calendars.id, calendarId), eq(calendars.familyId, familyId)));
	if (!cal || !cal.writable || !cal.syncEnabled) {
		throw new FormError('In diesen Kalender kann nicht geschrieben werden.');
	}
	return cal;
}

export async function writableCalendarIds(familyId: string) {
	return (await listCalendars(familyId))
		.filter((c) => c.writable && c.syncEnabled)
		.map((c) => c.id);
}

export async function createEvent(family: Pick<Family, 'id'>, input: EventInput) {
	const cal = await writableCalendar(family.id, input.calendarId);
	const [created] = await db
		.insert(events)
		.values({ familyId: family.id, ...input, dirty: !!cal.accountId })
		.returning();
	publish(family.id, 'calendar');
	pushSoon(cal.accountId);
	return created;
}

export async function updateEvent(
	family: Pick<Family, 'id'>,
	id: string,
	input: EventInput,
	viewer?: Viewer
) {
	const found = await getEvent(family.id, id, viewer);
	if (!found) throw new FormError('Termin nicht gefunden.');
	if (!found.calendar.writable) throw new FormError('Dieser Termin kann nicht geändert werden.');
	// Kalender wechseln wird nicht unterstützt (bei Google wäre das ein Verschieben)
	const { calendarId: _ignored, ...fields } = input;
	void _ignored;
	await db
		.update(events)
		.set({
			...fields,
			dirty: !!found.calendar.accountId,
			updatedAt: new Date(),
			// Verschobene Termine werden erneut erinnert
			...(found.event.startAt.getTime() !== fields.startAt.getTime()
				? { reminderSentAt: null }
				: {})
		})
		.where(eq(events.id, found.event.id));
	publish(family.id, 'calendar');
	pushSoon(found.calendar.accountId);
}

/** Die Felder eines Termins für den Papierkorb */
export function trashCopy(e: typeof events.$inferSelect): TrashedEvent {
	return {
		title: e.title,
		description: e.description,
		location: e.location,
		allDay: e.allDay,
		startDate: e.startDate,
		endDate: e.endDate,
		startAt: e.startAt.toISOString(),
		endAt: e.endAt.toISOString(),
		memberIds: e.memberIds,
		recurring: e.recurring
	};
}

/**
 * Löscht einen Termin; eine Kopie liegt 30 Tage im Papierkorb. Gibt den Papierkorb-Eintrag
 * zurück (für das Änderungsprotokoll).
 */
export async function deleteEvent(
	familyId: string,
	id: string,
	viewer?: Viewer,
	by: { memberId: string | null; source: 'app' | 'tablet' | 'voice' } = {
		memberId: null,
		source: 'app'
	}
) {
	const found = await getEvent(familyId, id, viewer);
	if (!found) throw new FormError('Termin nicht gefunden.');
	if (!found.calendar.writable) throw new FormError('Dieser Termin kann nicht gelöscht werden.');
	const [trashed] = await db
		.insert(eventTrash)
		.values({
			familyId,
			calendarId: found.calendar.id,
			title: found.event.title,
			event: trashCopy(found.event),
			source: by.source,
			deletedBy: by.memberId
		})
		.returning();
	if (found.calendar.accountId && found.event.googleEventId) {
		await db.update(events).set({ deletedAt: new Date() }).where(eq(events.id, found.event.id));
	} else {
		await db.delete(events).where(eq(events.id, found.event.id));
	}
	publish(familyId, 'calendar');
	pushSoon(found.calendar.accountId);
	return { trash: trashed, event: found.event };
}

/** Papierkorb der letzten 30 Tage, neueste zuerst */
export async function listTrash(familyId: string, now = new Date()) {
	return db
		.select()
		.from(eventTrash)
		.where(
			and(
				eq(eventTrash.familyId, familyId),
				isNull(eventTrash.restoredAt),
				gt(eventTrash.deletedAt, new Date(now.getTime() - TRASH_DAYS * 86_400_000))
			)
		)
		.orderBy(sql`${eventTrash.deletedAt} desc`)
		.limit(200);
}

/**
 * Holt einen Termin aus dem Papierkorb zurück – als neuen Termin im selben Kalender (bei
 * Google neu angelegt). Ist der Kalender weg oder nicht mehr beschreibbar, im ersten
 * beschreibbaren.
 */
export async function restoreEvent(family: Pick<Family, 'id'>, trashId: string) {
	if (!UUID.test(trashId)) throw new FormError('Nicht gefunden.');
	const [row] = await db
		.select()
		.from(eventTrash)
		.where(and(eq(eventTrash.id, trashId), eq(eventTrash.familyId, family.id)));
	if (!row) throw new FormError('Nicht gefunden.');
	if (row.restoredAt) throw new FormError('Der Termin ist schon wieder da.');
	const writable = await writableCalendarIds(family.id);
	const calendarId =
		row.calendarId && writable.includes(row.calendarId) ? row.calendarId : writable[0];
	if (!calendarId) throw new FormError('Es gibt keinen Kalender, in den der Termin zurück kann.');
	const e = row.event;
	const created = await createEvent(family, {
		calendarId,
		title: e.title,
		description: e.description,
		location: e.location,
		allDay: e.allDay,
		startDate: e.startDate,
		endDate: e.endDate,
		startAt: new Date(e.startAt),
		endAt: new Date(e.endAt),
		memberIds: e.memberIds
	});
	await db.update(eventTrash).set({ restoredAt: new Date() }).where(eq(eventTrash.id, row.id));
	return created;
}

/** Alte Einträge aus dem Papierkorb entfernen */
export async function pruneTrash(now = new Date()) {
	await db
		.delete(eventTrash)
		.where(lt(eventTrash.deletedAt, new Date(now.getTime() - TRASH_DAYS * 86_400_000)));
}

/** Termine für die Tage [from, from + days) in der Zeitzone der Familie. */
export function eventsForDays(
	family: Pick<Family, 'id' | 'timezone'>,
	from: string,
	days: number,
	viewer: Viewer
) {
	return listEvents(
		family.id,
		startOfLocalDay(from, family.timezone),
		startOfLocalDay(addDays(from, days), family.timezone),
		viewer
	);
}
