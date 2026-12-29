/**
 * Doppelte Termine zusammenfassen: Steht derselbe Termin in mehreren Kalendern
 * (Mama und Papa haben beide „Elternabend“ eingetragen, ein geteilter Kalender ist doppelt abonniert),
 * zeigt FamHub ihn nur einmal – mit allen Beteiligten.
 *
 * Gleich heißt: anderer Kalender, gleicher Titel (ohne Groß/klein, Satzzeichen, Leerzeichen),
 * gleicher Beginn und gleiches Ende (ganztägig: gleiche Tage). Der Ort muss passen, wenn beide einen haben.
 */
export type MergeableEvent = {
	id: string;
	calendarId: string;
	title: string;
	location: string | null;
	description?: string | null;
	allDay: boolean;
	startDate: string | null;
	endDate: string | null;
	startAt: Date;
	endAt: Date;
	memberIds: string[];
	calendarMemberId: string | null;
	calendarColor: string;
	writable?: boolean;
	away?: string[];
};

export type Merged<T> = T & {
	/** Weitere Kalender, in denen derselbe Termin steht */
	alsoIn: { id: string; calendarId: string; calendarColor: string }[];
};

const norm = (s: string | null | undefined) =>
	(s ?? '')
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/ß/g, 'ss')
		.replace(/[^\p{L}\p{N}]+/gu, '');

function when(e: MergeableEvent): string {
	return e.allDay
		? `d:${e.startDate}:${e.endDate}`
		: `t:${e.startAt.getTime()}:${e.endAt.getTime()}`;
}

/** Ist `b` derselbe Termin wie `a`? */
export function sameEvent(a: MergeableEvent, b: MergeableEvent): boolean {
	if (a.calendarId === b.calendarId || a.allDay !== b.allDay || when(a) !== when(b)) return false;
	const ta = norm(a.title);
	if (!ta || ta !== norm(b.title)) return false;
	const la = norm(a.location);
	const lb = norm(b.location);
	return !la || !lb || la === lb || la.includes(lb) || lb.includes(la);
}

const people = (e: MergeableEvent) =>
	e.memberIds.length ? e.memberIds : e.calendarMemberId ? [e.calendarMemberId] : [];

/** Beste Vorlage: bearbeitbar, mit Ort und Beschreibung */
const score = (e: MergeableEvent) =>
	(e.writable ? 4 : 0) + (e.location ? 2 : 0) + (e.description ? 1 : 0);

export function mergeDuplicates<T extends MergeableEvent>(list: T[]): Merged<T>[] {
	const groups: T[][] = [];
	const byWhen = new Map<string, T[][]>();
	for (const e of list) {
		const key = `${when(e)}:${norm(e.title)}`;
		const candidates = byWhen.get(key) ?? [];
		const group = candidates.find((g) => g.every((x) => sameEvent(x, e)));
		if (group) group.push(e);
		else {
			const g = [e];
			candidates.push(g);
			byWhen.set(key, candidates);
			groups.push(g);
		}
	}
	return groups.map((g) => {
		if (g.length === 1) return { ...g[0], alsoIn: [] };
		const main = g.reduce((best, e) => (score(e) > score(best) ? e : best), g[0]);
		const rest = g.filter((e) => e !== main);
		const memberIds = [...new Set(g.flatMap(people))];
		const away = [...new Set(g.flatMap((e) => e.away ?? []))];
		return {
			...main,
			location: main.location || rest.find((e) => e.location)?.location || null,
			memberIds,
			...(main.away !== undefined || away.length ? { away } : {}),
			alsoIn: rest.map((e) => ({
				id: e.id,
				calendarId: e.calendarId,
				calendarColor: e.calendarColor
			}))
		};
	});
}
