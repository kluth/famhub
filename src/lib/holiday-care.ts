/**
 * Ferienbetreuung (P7): An welchen Ferientagen ist für welches Kind noch niemand eingeteilt?
 * Werktage in den Schulferien ohne Feiertage; Wochenenden betreuen die Eltern selbst.
 */
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import { holidayName, rangeText, type SchoolHoliday } from '#lib/holidays.js';

/** So viele Tage vorher warnt FamHub vor einer Lücke */
export const GAP_WARN_DAYS = 7;
/** Freie Betreuung ohne Person aus der Familie */
export const CARE_KINDS = {
	camp: 'Ferienprogramm/Hort',
	together: 'Zusammen Urlaub',
	other: 'Andere'
} as const;
export type CareKind = keyof typeof CARE_KINDS;
export const MAX_REQUEST_DAYS = 40;

export type CareEntry = { childId: string; day: string };
export type Gap = { day: string; childIds: string[] };

/** Werktage (Mo–Fr) der Ferien zwischen `from` und `to`, ohne gesetzliche Feiertage */
export function careDays(
	holidays: Pick<SchoolHoliday, 'start' | 'end'>[],
	from: string,
	to: string,
	state: string | null = null
): string[] {
	const days: string[] = [];
	for (const h of holidays) {
		let day = h.start > from ? h.start : from;
		const end = h.end < to ? h.end : to;
		while (day <= end) {
			if (isoWeekday(day) <= 5 && !holidayName(day, state) && !days.includes(day)) days.push(day);
			day = addDays(day, 1);
		}
	}
	return days.sort();
}

/**
 * Lücken: Ferientage, an denen ein Kind weder eingeteilt noch ohnehin abwesend (Urlaub) ist.
 * `away` sind Kind+Tag, die schon anders geregelt sind (Abwesenheit „Urlaub“).
 */
export function careGaps(
	days: string[],
	childIds: string[],
	entries: CareEntry[],
	away: CareEntry[] = []
): Gap[] {
	const covered = new Set([...entries, ...away].map((e) => `${e.childId}|${e.day}`));
	return days
		.map((day) => ({ day, childIds: childIds.filter((c) => !covered.has(`${c}|${day}`)) }))
		.filter((g) => g.childIds.length > 0);
}

/** Lücken in den nächsten 7 Tagen (heute nicht mehr: dafür ist es zu spät für eine Warnung) */
export function upcomingGaps(gaps: Gap[], today: string, within = GAP_WARN_DAYS): Gap[] {
	const last = addDays(today, within);
	return gaps.filter((g) => g.day > today && g.day <= last);
}

/** „Mo 3.8.“ */
export function careDayLabel(day: string): string {
	const names = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
	return `${names[isoWeekday(day) - 1]} ${Number(day.slice(8))}.${Number(day.slice(5, 7))}.`;
}

/** Text für die Warnung an die Eltern */
export function gapNotice(
	gaps: Gap[],
	names: Map<string, string>
): { title: string; body: string } | null {
	if (!gaps.length) return null;
	const lines = gaps
		.slice(0, 4)
		.map(
			(g) => `${careDayLabel(g.day)}: ${g.childIds.map((id) => names.get(id) ?? '?').join(', ')}`
		);
	const more = gaps.length > 4 ? ` und ${gaps.length - 4} weitere Tage` : '';
	return {
		title: '🏖️ Ferienbetreuung: noch offen',
		body: `${lines.join(' · ')}${more}. Im Plan eintragen oder Oma per Link fragen.`
	};
}

/** Die laufenden oder nächsten Ferien, für die Auswahl im Plan */
export function planHolidays(list: SchoolHoliday[], today: string, count = 3): SchoolHoliday[] {
	return list.filter((h) => h.end >= today).slice(0, count);
}

export function holidayLabel(h: SchoolHoliday): string {
	return `${h.name} (${rangeText(h)})`;
}
