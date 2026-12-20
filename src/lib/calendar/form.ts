import { addDays } from '#lib/chores/schedule.js';
import { localDate, localTime } from '#lib/time.js';
import type { EventFormValues } from '#lib/components/EventForm.svelte';

type EventLike = {
	calendarId: string;
	title: string;
	allDay: boolean;
	startDate: string | null;
	endDate: string | null;
	startAt: Date;
	endAt: Date;
	memberIds: string[];
	location: string | null;
	description: string | null;
};

/** Startwerte für einen neuen Termin: nächste volle Stunde, eine Stunde lang. */
export function newEventValues(
	date: string,
	calendarId: string,
	now: Date,
	timeZone: string,
	memberIds: string[] = []
): EventFormValues {
	const isToday = localDate(now, timeZone) === date;
	const hour = isToday ? Math.min(Number(localTime(now, timeZone).slice(0, 2)) + 1, 22) : 15;
	const pad = (n: number) => String(n).padStart(2, '0');
	return {
		title: '',
		date,
		allDay: false,
		startTime: `${pad(hour)}:00`,
		endTime: `${pad(hour + 1)}:00`,
		endDate: date,
		calendarId,
		memberIds,
		location: '',
		description: ''
	};
}

export function eventToValues(e: EventLike, timeZone: string): EventFormValues {
	return {
		title: e.title,
		date: e.allDay && e.startDate ? e.startDate : localDate(e.startAt, timeZone),
		allDay: e.allDay,
		startTime: e.allDay ? '15:00' : localTime(e.startAt, timeZone),
		endTime: e.allDay ? '16:00' : localTime(e.endAt, timeZone),
		endDate:
			e.allDay && e.endDate
				? addDays(e.endDate, -1)
				: localDate(new Date(e.endAt.getTime() - 1), timeZone),
		calendarId: e.calendarId,
		memberIds: e.memberIds,
		location: e.location ?? '',
		description: e.description ?? ''
	};
}
