import { addDays, dayNumber, isoWeekday, weekStart } from '#lib/chores/schedule.js';
import { localDate, localTime } from '#lib/time.js';

export type ViewEvent = {
	id: string;
	title: string;
	allDay: boolean;
	startDate: string | null;
	endDate: string | null;
	startAt: Date;
	endAt: Date;
	memberIds: string[];
	calendarMemberId: string | null;
	calendarColor: string;
	/** Beteiligte, die ausfallen (abgesagt, krank, verreist) */
	away?: string[];
};

/** Fallen alle Beteiligten aus, findet der Termin praktisch nicht statt */
export function everyoneAway(e: Pick<ViewEvent, 'memberIds' | 'away'>): boolean {
	return e.memberIds.length > 0 && e.memberIds.every((id) => e.away?.includes(id));
}

type MemberLike = { id: string; color: string };

/** Beteiligte: am Termin eingetragen, sonst der Besitzer des Kalenders. */
export function eventMemberIds(e: Pick<ViewEvent, 'memberIds' | 'calendarMemberId'>): string[] {
	if (e.memberIds.length) return e.memberIds;
	return e.calendarMemberId ? [e.calendarMemberId] : [];
}

/** Farbe: erste beteiligte Person, sonst Kalenderfarbe. */
export function eventColor(e: ViewEvent, members: MemberLike[]): string {
	for (const id of eventMemberIds(e)) {
		const m = members.find((x) => x.id === id);
		if (m) return m.color;
	}
	return e.calendarColor;
}

/** Alle lokalen Tage, die ein Termin berührt. */
export function eventDays(e: ViewEvent, timeZone: string): string[] {
	let first: string;
	let last: string;
	if (e.allDay && e.startDate && e.endDate) {
		first = e.startDate;
		last = addDays(e.endDate, -1);
	} else {
		first = localDate(e.startAt, timeZone);
		// Ende ist exklusiv: ein Termin bis 00:00 gehört nicht mehr zum Folgetag
		last = localDate(new Date(Math.max(e.startAt.getTime(), e.endAt.getTime() - 1)), timeZone);
	}
	const days: string[] = [];
	for (let d = first; d <= last && days.length < 366; d = addDays(d, 1)) days.push(d);
	return days.length ? days : [first];
}

/** Termine nach Tag gruppieren (nur für die angefragten Tage). */
export function groupByDay<T extends ViewEvent>(list: T[], days: string[], timeZone: string) {
	const map = new Map<string, T[]>(days.map((d) => [d, []]));
	for (const e of list) {
		for (const d of eventDays(e, timeZone)) map.get(d)?.push(e);
	}
	return map;
}

/** „16:00–17:30“, „ab 22:00“ (geht über den Tag hinaus) oder „ganztägig“. */
export function timeLabel(e: ViewEvent, day: string, timeZone: string): string {
	if (e.allDay) return 'ganztägig';
	const startDay = localDate(e.startAt, timeZone);
	const endDay = localDate(new Date(e.endAt.getTime() - 1), timeZone);
	const start = localTime(e.startAt, timeZone);
	const end = localTime(e.endAt, timeZone);
	if (startDay === day && endDay === day) return `${start}–${end}`;
	if (startDay === day) return `ab ${start}`;
	if (endDay === day) return `bis ${end}`;
	return 'ganztägig';
}

export function weekDays(date: string): string[] {
	const monday = weekStart(date);
	return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Monatsraster ab Montag, immer ganze Wochen. */
export function monthGrid(date: string): string[][] {
	const first = `${date.slice(0, 7)}-01`;
	const start = weekStart(first);
	const [y, m] = date.split('-').map(Number);
	const next = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`;
	const weeks: string[][] = [];
	for (let d = start; d < next; d = addDays(d, 7)) {
		weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
	}
	return weeks;
}

export function shiftMonth(date: string, delta: number): string {
	const [y, m] = date.split('-').map(Number);
	const total = y * 12 + (m - 1) + delta;
	return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`;
}

const dayFmt = new Intl.DateTimeFormat('de-DE', {
	weekday: 'long',
	day: 'numeric',
	month: 'long',
	timeZone: 'UTC'
});
const monthFmt = new Intl.DateTimeFormat('de-DE', {
	month: 'long',
	year: 'numeric',
	timeZone: 'UTC'
});
const shortFmt = new Intl.DateTimeFormat('de-DE', {
	day: 'numeric',
	month: 'short',
	timeZone: 'UTC'
});

function utc(date: string) {
	return new Date(dayNumber(date) * 86_400_000);
}

/** „Montag, 21. Dezember“ – mit „Heute“/„Morgen“, wenn passend. */
export function dayLabel(date: string, today: string): string {
	const diff = dayNumber(date) - dayNumber(today);
	const base = dayFmt.format(utc(date));
	if (diff === 0) return `Heute, ${base}`;
	if (diff === 1) return `Morgen, ${base}`;
	return base;
}

export function monthLabel(date: string) {
	return monthFmt.format(utc(date));
}

export function rangeLabel(from: string, to: string) {
	return `${shortFmt.format(utc(from))} – ${shortFmt.format(utc(to))}`;
}

export const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export function weekdayShort(date: string) {
	return WEEKDAY_SHORT[isoWeekday(date) - 1];
}

export function dayOfMonth(date: string) {
	return Number(date.slice(8, 10));
}
