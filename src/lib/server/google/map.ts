import { startOfLocalDay } from '#lib/time.js';

/** Ausschnitt einer Google-Calendar-Event-Ressource. */
export type GoogleEvent = {
	id: string;
	etag?: string;
	status?: 'confirmed' | 'tentative' | 'cancelled';
	summary?: string;
	description?: string;
	location?: string;
	start?: { date?: string; dateTime?: string; timeZone?: string };
	end?: { date?: string; dateTime?: string; timeZone?: string };
	recurringEventId?: string;
};

export type EventTiming = {
	allDay: boolean;
	startDate: string | null;
	endDate: string | null;
	startAt: Date;
	endAt: Date;
};

export type LocalEventFields = EventTiming & {
	title: string;
	description: string | null;
	location: string | null;
	recurring: boolean;
};

/** Google → lokale Felder. Gibt null zurück, wenn der Termin unbrauchbar ist. */
export function fromGoogle(g: GoogleEvent, timeZone: string): LocalEventFields | null {
	if (g.status === 'cancelled' || !g.start || !g.end) return null;
	let timing: EventTiming;
	if (g.start.date && g.end.date) {
		timing = {
			allDay: true,
			startDate: g.start.date,
			endDate: g.end.date,
			startAt: startOfLocalDay(g.start.date, timeZone),
			endAt: startOfLocalDay(g.end.date, timeZone)
		};
	} else if (g.start.dateTime && g.end.dateTime) {
		timing = {
			allDay: false,
			startDate: null,
			endDate: null,
			startAt: new Date(g.start.dateTime),
			endAt: new Date(g.end.dateTime)
		};
	} else return null;
	if (Number.isNaN(timing.startAt.getTime()) || Number.isNaN(timing.endAt.getTime())) return null;
	return {
		...timing,
		title: g.summary?.trim() || '(ohne Titel)',
		description: g.description?.slice(0, 4000) || null,
		location: g.location?.slice(0, 300) || null,
		recurring: !!g.recurringEventId
	};
}

/** Lokale Felder → Google-Request-Body (für insert/patch). */
export function toGoogle(
	e: Pick<LocalEventFields, 'title' | 'description' | 'location'> & EventTiming,
	timeZone: string
) {
	return {
		summary: e.title,
		description: e.description ?? '',
		location: e.location ?? '',
		start: e.allDay
			? { date: e.startDate, dateTime: null }
			: { dateTime: e.startAt.toISOString(), timeZone, date: null },
		end: e.allDay
			? { date: e.endDate, dateTime: null }
			: { dateTime: e.endAt.toISOString(), timeZone, date: null }
	};
}
