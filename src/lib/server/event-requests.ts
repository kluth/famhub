/**
 * Termine per Sprache (P2): Eltern tragen nach einer Rückfrage direkt ein, Kinder reichen
 * nur Wünsche ein, und betrifft ein Termin einen anderen Erwachsenen, entscheidet der.
 */
import { and, desc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { eventRequests, type Family, type Member } from './db/schema.js';
import { createEvent, ensureLocalCalendar, eventsForDays } from './calendar.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import type { Viewer } from '#lib/calendar/filters.js';
import { localDate, localTime, startOfLocalDay, zonedToUtc } from '#lib/time.js';

export type VoiceEvent = { title: string; day: string; time: string | null; memberIds: string[] };

const UUID = /^[0-9a-f-]{36}$/i;

/** Eine Stunde, wenn nichts anderes gesagt wurde; ohne Uhrzeit ganztägig */
export async function addVoiceEvent(family: Pick<Family, 'id' | 'timezone'>, e: VoiceEvent) {
	const cal = await ensureLocalCalendar(family.id);
	if (!e.time) {
		const end = addDays(e.day, 1);
		return createEvent(family, {
			calendarId: cal.id,
			title: e.title,
			location: null,
			description: null,
			allDay: true,
			startDate: e.day,
			endDate: end,
			startAt: startOfLocalDay(e.day, family.timezone),
			endAt: startOfLocalDay(end, family.timezone),
			memberIds: e.memberIds
		});
	}
	const startAt = zonedToUtc(e.day, e.time, family.timezone);
	return createEvent(family, {
		calendarId: cal.id,
		title: e.title,
		location: null,
		description: null,
		allDay: false,
		startDate: null,
		endDate: null,
		startAt,
		endAt: new Date(startAt.getTime() + 60 * 60 * 1000),
		memberIds: e.memberIds
	});
}

/** Was am Tag schon im Weg steht: zur selben Zeit (±1 Std.) bei denselben Personen oder für alle */
export async function eventClashes(
	family: Pick<Family, 'id' | 'timezone'>,
	e: VoiceEvent,
	viewer: Viewer
) {
	const list = await eventsForDays(family, e.day, 1, viewer);
	return list
		.filter((x) => !x.allDay && localDate(x.startAt, family.timezone) === e.day)
		.filter(
			(x) =>
				!e.memberIds.length ||
				!x.memberIds.length ||
				x.memberIds.some((id: string) => e.memberIds.includes(id))
		)
		.filter((x) => {
			if (!e.time) return false;
			const start = zonedToUtc(e.day, e.time, family.timezone).getTime();
			return (
				x.startAt.getTime() < start + 60 * 60 * 1000 && x.endAt.getTime() > start - 30 * 60 * 1000
			);
		})
		.map((x) => ({ title: x.title, time: localTime(x.startAt, family.timezone) }));
}

/** Wunsch eines Kindes (an die Eltern) oder Anfrage an einen anderen Erwachsenen */
export async function requestEvent(
	family: Pick<Family, 'id'>,
	from: Pick<Member, 'id' | 'displayName'>,
	e: VoiceEvent,
	to: Pick<Member, 'id'> | null
) {
	const [row] = await db
		.insert(eventRequests)
		.values({
			familyId: family.id,
			fromMemberId: from.id,
			toMemberId: to?.id ?? null,
			title: e.title.slice(0, 80),
			day: e.day,
			time: e.time,
			memberIds: e.memberIds
		})
		.returning();
	publish(family.id, 'calendar');
	const when = e.time ? `${e.day} um ${e.time}` : e.day;
	notify(
		to ? { familyId: family.id, memberIds: [to.id] } : { familyId: family.id, onlyParents: true },
		{
			kind: 'calendar',
			title: `📅 ${from.displayName} fragt: ${e.title}`,
			body: `${when} – eintragen?`,
			url: '/app/calendar',
			tag: `event-request-${row.id}`,
			actions: [
				{
					action: 'yes',
					title: 'Eintragen',
					post: '/app/calendar?/request',
					fields: { id: row.id, ok: '1' }
				},
				{
					action: 'no',
					title: 'Nein',
					post: '/app/calendar?/request',
					fields: { id: row.id, ok: '0' }
				}
			]
		}
	);
	return row;
}

function decides(r: { toMemberId: string | null }, member: Pick<Member, 'id' | 'role'>) {
	return r.toMemberId ? r.toMemberId === member.id : member.role === 'parent';
}

/** Offene Anfragen, über die diese Person entscheidet */
export async function openRequestsFor(familyId: string, member: Pick<Member, 'id' | 'role'>) {
	const rows = await db
		.select()
		.from(eventRequests)
		.where(and(eq(eventRequests.familyId, familyId), eq(eventRequests.status, 'asked')))
		.orderBy(desc(eventRequests.createdAt))
		.limit(30);
	return rows.filter((r) => decides(r, member));
}

export async function decideRequest(
	family: Pick<Family, 'id' | 'timezone'>,
	member: Pick<Member, 'id' | 'role' | 'displayName'>,
	id: string,
	ok: boolean
) {
	if (!UUID.test(id)) throw new FormError('Anfrage nicht gefunden.');
	const [r] = await db
		.select()
		.from(eventRequests)
		.where(and(eq(eventRequests.id, id), eq(eventRequests.familyId, family.id)));
	if (!r || !decides(r, member)) throw new FormError('Anfrage nicht gefunden.');
	if (r.status !== 'asked') return r;
	const event = ok
		? await addVoiceEvent(family, {
				title: r.title,
				day: r.day,
				time: r.time,
				memberIds: r.memberIds
			})
		: null;
	const [done] = await db
		.update(eventRequests)
		.set({ status: ok ? 'yes' : 'no', decidedBy: member.id, eventId: event?.id ?? null })
		.where(eq(eventRequests.id, r.id))
		.returning();
	publish(family.id, 'calendar');
	if (r.fromMemberId) {
		notify(
			{ familyId: family.id, memberIds: [r.fromMemberId] },
			{
				kind: 'calendar',
				title: ok ? `✅ ${r.title} ist eingetragen` : `❌ ${r.title} wird nichts`,
				body: `${member.displayName} hat entschieden.`,
				url: '/app/calendar'
			}
		);
	}
	return done;
}
