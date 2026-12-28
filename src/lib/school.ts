/**
 * Stundenplan aus WebUntis: Stunden umrechnen, Ausfälle und Vertretungen erkennen und einen
 * Schultag zusammenfassen („erst zur 3. Stunde“, „aus um 11:30 statt 13:05“).
 * Reine Logik ohne Datenbank und Netz.
 */
import { isoWeekday } from '#lib/chores/schedule.js';

export type LessonStatus = 'normal' | 'cancelled' | 'changed';

export type Lesson = {
	key: string;
	day: string;
	start: string;
	end: string;
	period: number | null;
	subject: string;
	subjectLong: string | null;
	room: string | null;
	teacher: string | null;
	status: LessonStatus;
	note: string | null;
};

/** Gefundener Schüler (Typ 5) oder Klasse (Typ 1) zum Zuordnen */
export type UntisPerson = { type: 1 | 5; id: number; name: string };

type Short = { id: number; name: string; longname?: string; orgid?: number; orgname?: string };

export type UntisPeriod = {
	id: number;
	date: number;
	startTime: number;
	endTime: number;
	su?: Short[];
	ro?: Short[];
	te?: Short[];
	kl?: Short[];
	code?: string;
	lstext?: string;
	substText?: string;
	info?: string;
	activityType?: string;
};

/** Raster der Schule: je Wochentag (1 = Sonntag … 7 = Samstag) die Stunden */
export type UntisTimegrid = {
	day: number;
	timeUnits: { name: string; startTime: number; endTime: number }[];
}[];

/** So weit voraus holt FamHub den Stundenplan */
export const SCHOOL_DAYS_AHEAD = 13;

/** 745 → „07:45“ */
export function untisTime(n: number): string {
	const h = Math.floor(n / 100);
	const m = n % 100;
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 20261223 → „2026-12-23“ */
export function untisDay(n: number): string {
	const s = String(n);
	return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

/** „2026-12-23“ → 20261223 */
export function toUntisDate(day: string): number {
	return Number(day.replaceAll('-', ''));
}

/** Nummer der Stunde aus dem Raster („3“ → 3), sonst null */
export function periodNumber(grid: UntisTimegrid, day: string, startTime: number): number | null {
	const untisWeekday = (isoWeekday(day) % 7) + 1;
	const unit = grid
		.find((d) => d.day === untisWeekday)
		?.timeUnits.find((u) => u.startTime === startTime);
	const n = unit ? Number.parseInt(unit.name, 10) : Number.NaN;
	return Number.isFinite(n) && n > 0 && n < 20 ? n : null;
}

function names(list: Short[] | undefined): string | null {
	const out = (list ?? []).map((x) => x.name).filter(Boolean);
	return out.length ? out.join(', ') : null;
}

function clean(text: string | undefined): string | null {
	const t = (text ?? '').replace(/\s+/g, ' ').trim();
	return t ? t.slice(0, 120) : null;
}

/** Eine Stunde aus WebUntis in die eigene Form bringen */
export function lessonFromUntis(p: UntisPeriod, grid: UntisTimegrid): Lesson {
	const day = untisDay(p.date);
	const su = p.su?.[0];
	const notes: string[] = [];
	let status: LessonStatus =
		p.code === 'cancelled' ? 'cancelled' : p.code === 'irregular' ? 'changed' : 'normal';
	const movedRoom = (p.ro ?? []).find((r) => r.orgname);
	if (movedRoom && status !== 'cancelled') {
		notes.push(`Raum ${movedRoom.name} statt ${movedRoom.orgname}`);
		status = 'changed';
	}
	if ((p.te ?? []).some((t) => t.orgid) && status !== 'cancelled') {
		notes.push('Vertretung');
		status = 'changed';
	}
	for (const text of [p.substText, p.info]) {
		const t = clean(text);
		if (t && !notes.includes(t)) notes.push(t);
	}
	const start = untisTime(p.startTime);
	return {
		key: `${p.id}-${start.replace(':', '')}`,
		day,
		start,
		end: untisTime(p.endTime),
		period: periodNumber(grid, day, p.startTime),
		subject: clean(su?.name) ?? clean(p.lstext) ?? clean(p.activityType) ?? 'Unterricht',
		subjectLong: clean(su?.longname),
		room: names(p.ro),
		teacher: names(p.te),
		status,
		note: notes.length ? notes.join(' · ') : null
	};
}

/** Alle Stunden, nach Tag und Beginn sortiert (Ausfall vor Ersatz zur selben Zeit) */
export function lessonsFromUntis(periods: UntisPeriod[], grid: UntisTimegrid): Lesson[] {
	const order: Record<LessonStatus, number> = { cancelled: 0, normal: 1, changed: 2 };
	return periods
		.filter((p) => p.date > 0 && p.startTime >= 0 && p.endTime > p.startTime)
		.map((p) => lessonFromUntis(p, grid))
		.sort(
			(a, b) =>
				a.day.localeCompare(b.day) ||
				a.start.localeCompare(b.start) ||
				order[a.status] - order[b.status] ||
				a.subject.localeCompare(b.subject)
		);
}

/** „Mathematik (3. Std.)“ – kurze Fächernamen ausgeschrieben, lange abgekürzt */
export function lessonLabel(l: Pick<Lesson, 'subject' | 'subjectLong' | 'period' | 'start'>) {
	const name = l.subjectLong && l.subjectLong.length <= 16 ? l.subjectLong : l.subject;
	return l.period ? `${name} (${l.period}. Std.)` : `${name} um ${l.start}`;
}

/** „Mathe (3. Std.) fällt aus“, „Deutsch (4. Std.): Raum B12 statt A3“ */
export function changeText(l: Lesson): string {
	if (l.status === 'cancelled') return `${lessonLabel(l)} fällt aus`;
	return `${lessonLabel(l)}: ${l.note ?? 'geändert'}`;
}

export type SchoolDay = {
	day: string;
	/** Erste und letzte Stunde, die stattfindet (null: alles fällt aus) */
	start: string | null;
	end: string | null;
	/** Nach Plan, Ausfälle mitgezählt */
	regularStart: string;
	regularEnd: string;
	/** Erste stattfindende Stunde, falls sie nicht die erste nach Plan ist */
	startPeriod: number | null;
	changes: string[];
};

/** Einen Schultag zusammenfassen; null, wenn an dem Tag keine Stunden im Plan stehen */
export function schoolDay(lessons: Lesson[], day: string): SchoolDay | null {
	const all = lessons.filter((l) => l.day === day);
	if (!all.length) return null;
	const held = all.filter((l) => l.status !== 'cancelled');
	const first = held.reduce<Lesson | null>((a, l) => (!a || l.start < a.start ? l : a), null);
	const regularStart = all.reduce((a, l) => (l.start < a ? l.start : a), all[0].start);
	const regularEnd = all.reduce((a, l) => (l.end > a ? l.end : a), all[0].end);
	const end = held.reduce<string | null>((a, l) => (!a || l.end > a ? l.end : a), null);
	// Ersatzstunden zur selben Zeit machen einen Ausfall wett – dann zählt nur der Ersatz
	const replaced = (l: Lesson) =>
		l.status === 'cancelled' && held.some((h) => h.start === l.start && h.status === 'changed');
	return {
		day,
		start: first?.start ?? null,
		end,
		regularStart,
		regularEnd,
		startPeriod: first && first.start > regularStart ? first.period : null,
		changes: all.filter((l) => l.status !== 'normal' && !replaced(l)).map(changeText)
	};
}

/** Ist am Tag etwas anders als sonst? */
export function isUnusual(d: SchoolDay): boolean {
	return (
		d.start === null ||
		d.start > d.regularStart ||
		(!!d.end && d.end < d.regularEnd) ||
		d.changes.length > 0
	);
}

/** Kurze Zusammenfassung für Mitteilung und Sprache */
export function schoolDayText(d: SchoolDay): string {
	if (d.start === null) return 'Alle Stunden fallen aus.';
	const parts: string[] = [];
	if (d.start > d.regularStart) {
		parts.push(
			d.startPeriod ? `Erst zur ${d.startPeriod}. Stunde (${d.start}).` : `Erst um ${d.start}.`
		);
	}
	if (d.end && d.end < d.regularEnd) parts.push(`Schule aus um ${d.end} statt ${d.regularEnd}.`);
	const rest = d.changes.slice(0, 4);
	if (rest.length) parts.push(rest.join(' · ') + (d.changes.length > 4 ? ' …' : ''));
	return parts.join(' ');
}

/** Adresse aus dem Browser („https://neilo.webuntis.com/WebUntis/?school=abc#/…“) zerlegen */
export function parseUntisUrl(input: string): { server: string; school: string } | null {
	let url: URL;
	try {
		url = new URL(input.trim());
	} catch {
		return null;
	}
	const server = url.hostname.toLowerCase();
	if (!isUntisServer(server)) return null;
	const school =
		url.searchParams.get('school') ??
		new URLSearchParams(url.hash.split('?')[1] ?? '').get('school');
	return school ? { server, school: school.trim() } : null;
}

/** Nur echte WebUntis-Server – FamHub soll keine beliebigen Adressen abfragen */
export function isUntisServer(host: string): boolean {
	return /^[a-z0-9][a-z0-9-]{0,40}\.webuntis\.com$/i.test(host);
}

/** Montag der Woche, in der `day` liegt (am Wochenende: der nächste Montag) */
export function schoolWeekStart(day: string): string {
	const wd = isoWeekday(day);
	const shift = wd >= 6 ? 8 - wd : 1 - wd;
	const d = new Date(`${day}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + shift);
	return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// P15: Stundenplan von Hand, Hort, Untis-Wächter, neues Schuljahr

/** Eine Zeile im Stundenplan von Hand: Stunde oder Hort/Betreuung, je Wochentag */
export type TimetableEntry = {
	id: string;
	memberId: string;
	/** 1 = Montag … 5 = Freitag */
	weekday: number;
	start: string;
	end: string;
	subject: string;
	kind: 'lesson' | 'care';
	/** Gültig ab/bis (YYYY-MM-DD): neuer Plan zum neuen Schuljahr */
	validFrom?: string | null;
	validUntil?: string | null;
};

const within = (e: { validFrom?: string | null; validUntil?: string | null }, day: string) =>
	(!e.validFrom || e.validFrom <= day) && (!e.validUntil || day <= e.validUntil);

/** Stunden aus dem Plan von Hand für einen Zeitraum – an freien Tagen (Ferien, Feiertag) keine */
export function manualLessons(
	entries: TimetableEntry[],
	days: string[],
	isFree: (day: string) => boolean
): (Lesson & { memberId: string })[] {
	const out: (Lesson & { memberId: string })[] = [];
	for (const day of days) {
		if (isFree(day)) continue;
		const weekday = ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
		for (const e of entries) {
			if (e.kind !== 'lesson' || e.weekday !== weekday || !within(e, day)) continue;
			out.push({
				memberId: e.memberId,
				key: `manual:${e.id}`,
				day,
				start: e.start,
				end: e.end,
				period: null,
				subject: e.subject,
				subjectLong: null,
				room: null,
				teacher: null,
				status: 'normal',
				note: null
			});
		}
	}
	return out.sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start));
}

/** Hort/Betreuung an einem Wochentag: „Hort bis 16:00“ */
export function careOn(
	entries: TimetableEntry[],
	memberId: string,
	weekday: number,
	day: string | null = null
) {
	return entries
		.filter(
			(e) =>
				e.kind === 'care' &&
				e.memberId === memberId &&
				e.weekday === weekday &&
				(!day || within(e, day))
		)
		.sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * Untis-Wächter: Ein zugeordneter Plan ohne eine einzige Stunde an mindestens drei Schultagen
 * ist kaputt (Klassenwechsel, neues Schuljahr, falsche Zuordnung) – nicht „frei“.
 */
export const EMPTY_PLAN_MIN_DAYS = 3;
export function planLooksEmpty(
	lessons: Pick<Lesson, 'day'>[],
	days: string[],
	isFree: (day: string) => boolean
): boolean {
	const schoolDays = days.filter((d) => {
		const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
		return wd !== 0 && wd !== 6 && !isFree(d);
	});
	if (schoolDays.length < EMPTY_PLAN_MIN_DAYS) return false;
	return !lessons.some((l) => schoolDays.includes(l.day));
}

/** So lange vor Ende der Sommerferien meldet sich der Schuljahres-Assistent */
export const SCHOOL_YEAR_LEAD_DAYS = 28;

/** Erster Schultag nach den Sommerferien, wenn er in den nächsten 4 Wochen liegt */
export function schoolYearStart(
	today: string,
	holidays: { name: string; start: string; end: string }[]
): string | null {
	const summer = holidays.find((h) => /sommer/i.test(h.name) && h.end >= today);
	if (!summer) return null;
	const end = new Date(`${summer.end}T12:00:00Z`);
	// Nächster Werktag nach dem letzten Ferientag
	do end.setUTCDate(end.getUTCDate() + 1);
	while (end.getUTCDay() === 0 || end.getUTCDay() === 6);
	const first = end.toISOString().slice(0, 10);
	const lead = (Date.parse(`${first}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000;
	return lead <= SCHOOL_YEAR_LEAD_DAYS ? first : null;
}

/** Was vor jedem neuen Schuljahr zu prüfen ist (je Kind) */
export const SCHOOL_YEAR_CHECKS = [
	{ key: 'plan', label: 'Klasse und Stundenplan neu zuordnen (WebUntis oder von Hand)' },
	{ key: 'way', label: 'Schulweg, Haltestelle und Losgehzeit prüfen – ggf. den Weg üben' },
	{ key: 'pack', label: 'Mitbringregeln (Sport, Schwimmen, Instrument) anpassen' },
	{ key: 'pickup', label: 'Hortzeiten und Abholberechtigte prüfen' },
	{ key: 'ticket', label: 'Schülerticket, Bücher und Material bestellt' }
] as const;
export type SchoolYearCheck = (typeof SCHOOL_YEAR_CHECKS)[number]['key'];
