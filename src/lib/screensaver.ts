/**
 * Was der Bildschirmschoner neben den Fotos zeigt: höchstens drei kurze Zeilen.
 */
import { localDate, localTime } from './time';

/** Antwort von /kiosk/screensaver */
export type SaverData = {
	photos: string[];
	weather: { temperature: number; icon: string; label: string } | null;
	lines: string[];
	/** Heute vor einem Jahr: diese Fotos zuerst, mit Beschriftung */
	memories?: { id: string; caption: string }[];
};

type SaverEvent = { title: string; allDay: boolean; startDate: string | null; startAt: Date };

export function saverLines(opts: {
	events: SaverEvent[];
	waste: string | null;
	now: Date;
	timeZone: string;
	max?: number;
}): string[] {
	const today = localDate(opts.now, opts.timeZone);
	const lines: string[] = [];
	if (opts.waste) lines.push(opts.waste);
	const timed = opts.events
		.filter(
			(e) => !e.allDay && e.startAt > opts.now && localDate(e.startAt, opts.timeZone) === today
		)
		.sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
		.map((e) => `${localTime(e.startAt, opts.timeZone)} ${e.title}`);
	const allDay = opts.events
		.filter((e) => e.allDay && e.startDate !== null && e.startDate <= today)
		.map((e) => `Heute: ${e.title}`);
	lines.push(...timed, ...allDay);
	return lines.slice(0, opts.max ?? 3);
}

/** Läuft der Bildschirmschoner? (nicht nachts, nur mit Fotos, nach der Wartezeit) */
export function saverDue(opts: {
	idleMs: number;
	minutes: number;
	photos: number;
	night: boolean;
}) {
	return opts.minutes > 0 && opts.photos > 0 && !opts.night && opts.idleMs >= opts.minutes * 60_000;
}
