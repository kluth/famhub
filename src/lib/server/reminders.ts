/** Verschickt fällige Termin-Erinnerungen als Push-Benachrichtigung. */
import { and, eq, gt, inArray, isNull, lt } from 'drizzle-orm';
import { REMINDER_INTERVAL_SECONDS } from '$app/env/private';
import { db } from './db/index.js';
import { calendars, events, families, googleAccounts } from './db/schema.js';
import { calendarOwner } from './calendar.js';
import { listFilters } from './calendar-filters.js';
import { privateOwner, type CalendarFilter } from '#lib/calendar/filters.js';
import { notify } from './notify.js';
import { sendEveningNotices } from './special-days.js';
import { sendCourseNotices, sendMensaNotices } from './courses.js';
import { sendWasteNotices } from './waste.js';
import { sendHolidayHeadsUp } from './holidays.js';
import { sendCareGaps } from './holiday-care.js';
import { sendSchoolStart, sendTreeChores } from './time-profile.js';
import { sendWarningNotices } from './warnings.js';
import { sendStormNotices } from './storm.js';
import { sendCommuteNotices } from './departures.js';
import { sendSchoolYearNotices } from './timetable.js';
import { sendReviewNotices } from './review.js';
import { sendReminderPushes } from './reminder-push.js';
import { listPackRules, sendPackNotices, sendPackPrep } from './morning.js';
import { eventPackItems, joinList } from '#lib/morning.js';
import { sendDeadlineReminders } from './deadlines.js';
import { sendWeekBriefs } from './week-brief.js';
import { sendPicnicCutoffs } from './picnic-basket.js';
import { sendRushNotices } from './delivery-plan.js';
import { sendEscortGaps } from './escort.js';
import { sendAwayReports } from './away.js';
import { sendTripNotices } from './trip.js';
import { creditEscorts } from './bonus.js';
import { sendPantryNotices } from './pantry.js';
import { syncSchools } from './untis.js';
import { refreshParcels } from './parcels.js';
import { sendHealthNotices } from './health.js';
import { sendCareNotices } from './care.js';
import { sendPetNotices } from './pets.js';
import { sendTogetherNotices } from './together.js';
import { sendMotivationTrends } from './progress.js';
import { REMINDER_LEAD_MINUTES, reminderDue, reminderText } from '#lib/calendar/reminders.js';

const MINUTE = 60_000;
let timer: ReturnType<typeof setInterval> | null = null;

export async function sendDueReminders(now = new Date()) {
	const rows = await db
		.select({
			event: events,
			calendarMemberId: calendars.memberId,
			writable: calendars.writable,
			ownerId: calendarOwner,
			timezone: families.timezone
		})
		.from(events)
		.innerJoin(calendars, eq(calendars.id, events.calendarId))
		.leftJoin(googleAccounts, eq(googleAccounts.id, calendars.accountId))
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

	// Ausblende-Regeln je Familie: „nur für mich“-Termine erinnern nur diese Person
	const filters = new Map<string, CalendarFilter[]>();
	for (const familyId of new Set(due.map((r) => r.event.familyId))) {
		filters.set(familyId, await listFilters(familyId));
	}

	// Mitbring-Regeln mit Stichwort: „Schwimmen“ → „Denk an: 🩱 Badesachen“ – auch für Erwachsene
	const rules = new Map<string, Awaited<ReturnType<typeof listPackRules>>>();
	for (const familyId of new Set(due.map((r) => r.event.familyId))) {
		rules.set(familyId, await listPackRules(familyId));
	}

	for (const { event, calendarMemberId, writable, ownerId, timezone } of due) {
		if (!claimedIds.has(event.id)) continue;
		const onlyFor = privateOwner(
			{ title: event.title, ownerId },
			filters.get(event.familyId) ?? []
		);
		const memberIds = onlyFor
			? [onlyFor]
			: event.memberIds.length
				? event.memberIds
				: calendarMemberId
					? [calendarMemberId]
					: undefined;
		const text = reminderText({ ...event, writable }, now, timezone);
		const pack = eventPackItems(
			event.title,
			memberIds ?? [],
			rules.get(event.familyId) ?? [],
			new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(event.startAt)
		);
		if (pack.length) {
			text.body += ` · Denk an: ${joinList(pack.map((p) => `${p.icon} ${p.item}`))}`;
		}
		notify(
			{ familyId: event.familyId, memberIds },
			{
				kind: 'calendar',
				...text,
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
		sendMotivationTrends().catch((e: unknown) =>
			console.error('Motivationstrend fehlgeschlagen', e)
		);
		sendEveningNotices().catch((e: unknown) => console.error('Tages-Hinweise fehlgeschlagen', e));
		sendPackPrep().catch((e: unknown) => console.error('Mitbringsel-Vorlauf fehlgeschlagen', e));
		sendCourseNotices().catch((e: unknown) => console.error('Kurs-Hinweis fehlgeschlagen', e));
		sendMensaNotices().catch((e: unknown) => console.error('Mensa-Hinweis fehlgeschlagen', e));
		sendWasteNotices().catch((e: unknown) => console.error('Müll-Hinweise fehlgeschlagen', e));
		sendHolidayHeadsUp().catch((e: unknown) => console.error('Ferien-Hinweis fehlgeschlagen', e));
		sendCareGaps().catch((e: unknown) => console.error('Ferienbetreuung fehlgeschlagen', e));
		sendSchoolStart().catch((e: unknown) => console.error('Schulstart-Liste fehlgeschlagen', e));
		sendTreeChores().catch((e: unknown) => console.error('Baum-Aufgabe fehlgeschlagen', e));
		sendWarningNotices().catch((e: unknown) => console.error('Wetterwarnungen fehlgeschlagen', e));
		sendStormNotices().catch((e: unknown) => console.error('Unwetter-Hinweis fehlgeschlagen', e));
		sendCommuteNotices().catch((e: unknown) => console.error('Pendel-Hinweis fehlgeschlagen', e));
		sendSchoolYearNotices().catch((e: unknown) =>
			console.error('Schuljahres-Hinweis fehlgeschlagen', e)
		);
		sendReviewNotices().catch((e: unknown) => console.error('Durchsicht fehlgeschlagen', e));
		sendPackNotices().catch((e: unknown) => console.error('Mitbring-Hinweis fehlgeschlagen', e));
		sendReminderPushes().catch((e: unknown) =>
			console.error('Erinnerungen aufs Handy fehlgeschlagen', e)
		);
		sendDeadlineReminders().catch((e: unknown) => console.error('Fristen fehlgeschlagen', e));
		sendEscortGaps().catch((e: unknown) => console.error('Abhol-Lücken fehlgeschlagen', e));
		sendWeekBriefs().catch((e: unknown) => console.error('Wochenbriefing fehlgeschlagen', e));
		sendPicnicCutoffs().catch((e: unknown) =>
			console.error('Picnic-Bestellschluss fehlgeschlagen', e)
		);
		sendRushNotices().catch((e: unknown) => console.error('Feiertags-Hinweis fehlgeschlagen', e));
		sendAwayReports().catch((e: unknown) => console.error('Abendbericht fehlgeschlagen', e));
		sendTripNotices().catch((e: unknown) => console.error('Reise-Hinweise fehlgeschlagen', e));
		creditEscorts().catch((e: unknown) => console.error('Punkte fürs Bringen fehlgeschlagen', e));
		sendPantryNotices().catch((e: unknown) => console.error('Vorrat-Hinweis fehlgeschlagen', e));
		syncSchools().catch((e: unknown) => console.error('Stundenplan-Abgleich fehlgeschlagen', e));
		refreshParcels().catch((e: unknown) => console.error('Paketverfolgung fehlgeschlagen', e));
		void sendHealthNotices();
		sendCareNotices().catch((e: unknown) => console.error('Pflege-Hinweise fehlgeschlagen', e));
		sendPetNotices().catch((e: unknown) => console.error('Tier-Hinweise fehlgeschlagen', e));
		void sendTogetherNotices();
	}, REMINDER_INTERVAL_SECONDS * 1000);
	timer.unref();
}
