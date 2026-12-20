/** Verschickt fällige Termin-Erinnerungen als Push-Benachrichtigung. */
import { and, eq, gt, inArray, isNull, lt } from 'drizzle-orm';
import { REMINDER_INTERVAL_SECONDS } from '$app/env/private';
import { db } from './db/index.js';
import { calendars, events, families } from './db/schema.js';
import { notify } from './notify.js';
import { sendEveningNotices } from './special-days.js';
import { sendWasteNotices } from './waste.js';
import { REMINDER_LEAD_MINUTES, reminderDue, reminderText } from '#lib/calendar/reminders.js';

const MINUTE = 60_000;
let timer: ReturnType<typeof setInterval> | null = null;

export async function sendDueReminders(now = new Date()) {
	const rows = await db
		.select({
			event: events,
			calendarMemberId: calendars.memberId,
			writable: calendars.writable,
			timezone: families.timezone
		})
		.from(events)
		.innerJoin(calendars, eq(calendars.id, events.calendarId))
		.innerJoin(families, eq(families.id, events.familyId))
		.where(
			and(
				isNull(events.reminderSentAt),
				isNull(events.deletedAt),
				isNull(families.disabledAt),
				eq(calendars.syncEnabled, true),
				// Ganztägige Termine beginnen um Mitternacht Ortszeit, daher ein Tag Vorlauf
				gt(events.startAt, new Date(now.getTime() - 26 * 60 * MINUTE)),
				lt(events.startAt, new Date(now.getTime() + (REMINDER_LEAD_MINUTES + 1) * MINUTE))
			)
		);
	const due = rows.filter((r) =>
		reminderDue({ ...r.event, writable: r.writable }, now, r.timezone)
	);
	if (due.length === 0) return 0;

	// Erst markieren, dann senden: so wird auch bei parallelen Läufen nur einmal erinnert
	const claimed = await db
		.update(events)
		.set({ reminderSentAt: now })
		.where(
			and(
				inArray(
					events.id,
					due.map((r) => r.event.id)
				),
				isNull(events.reminderSentAt)
			)
		)
		.returning({ id: events.id });
	const claimedIds = new Set(claimed.map((c) => c.id));

	for (const { event, calendarMemberId, writable, timezone } of due) {
		if (!claimedIds.has(event.id)) continue;
		const memberIds = event.memberIds.length
			? event.memberIds
			: calendarMemberId
				? [calendarMemberId]
				: undefined;
		notify(
			{ familyId: event.familyId, memberIds },
			{
				kind: 'calendar',
				...reminderText({ ...event, writable }, now, timezone),
				url: '/app/calendar',
				tag: `event-${event.id}`
			}
		);
	}
	return claimedIds.size;
}

export function startReminders() {
	if (timer) return;
	timer = setInterval(() => {
		sendDueReminders().catch((e: unknown) => console.error('Erinnerungen fehlgeschlagen', e));
		sendEveningNotices().catch((e: unknown) => console.error('Tages-Hinweise fehlgeschlagen', e));
		sendWasteNotices().catch((e: unknown) => console.error('Müll-Hinweise fehlgeschlagen', e));
	}, REMINDER_INTERVAL_SECONDS * 1000);
	timer.unref();
}
