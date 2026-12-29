/**
 * Kurse und Vereine (P21c): fester Wochentag, Zeiten, Ort, Block mit Ende („bis zu den
 * Osterferien“), Anmeldefrist und was mit muss. Neue Zeiten ab einem Tag teilen den Kurs.
 */
import { addDays, dayNumber, isoWeekday, WEEKDAYS } from '#lib/chores/schedule.js';
import type { PackItem } from '#lib/morning.js';

export const COURSE_TITLE_MAX = 60;
export const COURSE_BRING_MAX = 200;
export const MAX_COURSES = 40;
/** So viele Tage vor dem Block-Ende fragt FamHub nach */
export const COURSE_END_NOTICE_DAYS = 14;
export const COURSE_ICONS = [
	'🏊',
	'⚽',
	'🤸',
	'🎵',
	'🎨',
	'🥋',
	'🩰',
	'🎾',
	'🏀',
	'🧗',
	'♟️',
	'📚'
];

export type CourseLike = {
	id: string;
	memberId: string;
	title: string;
	icon: string;
	weekday: number;
	start: string;
	end: string;
	place: string | null;
	fromDay: string;
	untilDay: string | null;
	signupBy: string | null;
	bring: string | null;
};

/** Findet der Kurs an diesem Tag statt? */
export function courseOn(c: Pick<CourseLike, 'weekday' | 'fromDay' | 'untilDay'>, day: string) {
	return isoWeekday(day) === c.weekday && day >= c.fromDay && (!c.untilDay || day <= c.untilDay);
}

/** Was mit muss: „Badesachen, Handtuch“ → einzelne Einträge für die Mitbringliste */
export function courseItems(c: CourseLike): PackItem[] {
	return (c.bring ?? '')
		.split(/[,;\n]/)
		.map((x) => x.trim())
		.filter(Boolean)
		.slice(0, 6)
		.map((item, i) => ({ key: `course:${c.id}:${i}`, icon: c.icon, item, why: c.title }));
}

const dm = (day: string) => `${Number(day.slice(8, 10))}.${Number(day.slice(5, 7))}.`;

/** „Mo 15:00–16:00 · Hallenbad · bis 20.3.“ */
export function courseText(c: CourseLike): string {
	const wd = WEEKDAYS.find((d) => d.value === c.weekday)?.short ?? '';
	return [`${wd} ${c.start}–${c.end}`, c.place, c.untilDay ? `bis ${dm(c.untilDay)}` : null]
		.filter(Boolean)
		.join(' · ');
}

/** Endet der Block bald? Tage bis zum Ende, sonst null */
export function endsIn(c: Pick<CourseLike, 'untilDay'>, today: string): number | null {
	if (!c.untilDay || c.untilDay < today) return null;
	const days = dayNumber(c.untilDay) - dayNumber(today);
	return days <= COURSE_END_NOTICE_DAYS ? days : null;
}

/** Hinweis an die Eltern vor dem Block-Ende */
export function endNotice(c: CourseLike, child: string, today: string) {
	const days = endsIn(c, today);
	const when = days === 0 ? 'heute' : days === 1 ? 'morgen' : `am ${dm(c.untilDay ?? today)}`;
	return {
		title: `${c.icon} ${c.title} (${child}) endet ${when}`,
		body: 'Weiter anmelden? Neue Zeiten trägst du unter „Kurse & Mensa“ ein.'
	};
}

/**
 * Neue Zeiten ab einem Tag: Der alte Kurs endet am Vortag, der neue beginnt am Tag.
 * null, wenn der Tag vor dem Beginn oder nach dem Ende liegt.
 */
export function splitDays(c: Pick<CourseLike, 'fromDay' | 'untilDay'>, from: string) {
	if (from <= c.fromDay || (c.untilDay && from > c.untilDay)) return null;
	return { oldUntil: addDays(from, -1), newFrom: from, newUntil: c.untilDay };
}

/** Für die Sprache: „Ben: Schwimmen Mo 15:00–16:00 · Hallenbad“ */
export function coursesSpeech(list: { child: string; course: CourseLike }[], today: string) {
	const running = list.filter(({ course }) => !course.untilDay || course.untilDay >= today);
	if (!running.length) return 'Es sind keine Kurse eingetragen.';
	return running
		.map(({ child, course }) => {
			const text = `${child}: ${course.title} ${courseText(course).replace('–', ' bis ').replaceAll(' · ', ', ')}`;
			return text.endsWith('.') ? text : `${text}.`;
		})
		.join(' ');
}
