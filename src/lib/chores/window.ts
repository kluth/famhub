import { isRainy } from '#lib/morning.js';
import {
	WEEKDAYS,
	addDays,
	dayNumber,
	intervalStart,
	isoWeekday,
	weekStart,
	weeksStart,
	type ChoreTiming
} from './schedule.js';

/**
 * Spielraum einer Aufgabe: Sie muss nicht an einem bestimmten Tag erledigt werden, sondern
 * irgendwann bis `end` („diese Woche“, „bis Monatsende“). Danach ist sie überfällig.
 */
export type ChoreWindow = {
	/** Letzter Tag, an dem sie noch pünktlich ist (YYYY-MM-DD) */
	end: string;
	/** Bis wann sie als überfällig stehen bleibt (danach beginnt der nächste Zeitraum) */
	until: string;
	/** Tage inklusive heute bis `end` (0 = überfällig) */
	daysLeft: number;
	overdue: boolean;
};

const daysInMonth = (month: string) => {
	const [y, m] = month.split('-').map(Number);
	return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** Zeitfenster der Aufgabe am Tag `date` – null, wenn sie an genau einem Tag dran ist */
export function choreWindow(rule: ChoreTiming, date: string): ChoreWindow | null {
	let end: string;
	let until: string;
	switch (rule.recurrence) {
		case 'weekly':
			end = until = addDays(weekStart(date), 6);
			break;
		case 'weeks': {
			const start = weeksStart(rule, date);
			end = addDays(start, 6);
			until = addDays(start, Math.max(1, rule.everyWeeks ?? 1) * 7 - 1);
			break;
		}
		case 'interval':
			if ((rule.everyDays ?? 1) <= 1) return null;
			end = until = addDays(intervalStart(rule, date), (rule.everyDays ?? 1) - 1);
			break;
		case 'monthly': {
			const month = date.slice(0, 7);
			end = until = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
			break;
		}
		default:
			return null;
	}
	if (rule.until && rule.until < end) end = rule.until;
	if (rule.until && rule.until < until) until = rule.until;
	const overdue = date > end;
	return { end, until, overdue, daysLeft: overdue ? 0 : dayNumber(end) - dayNumber(date) + 1 };
}

const weekdayOf = (date: string) => WEEKDAYS[isoWeekday(date) - 1];

/** „diese Woche · noch 3 Tage“, „heute letzter Tag“, „überfällig – war bis So. dran“ */
export function describeWindow(w: ChoreWindow, date: string): string {
	const short = `${weekdayOf(w.end).short}., ${Number(w.end.slice(8, 10))}.${Number(w.end.slice(5, 7))}.`;
	if (w.overdue) return `überfällig – war bis ${short} dran`;
	if (w.daysLeft === 1) return 'heute letzter Tag';
	const thisWeek = weekStart(w.end) === weekStart(date);
	return `${thisWeek ? 'diese Woche' : `bis ${short}`} · noch ${w.daysLeft} Tage`;
}

/** Tagesvorhersage, soweit für draußen wichtig */
export type OutdoorDay = {
	date: string;
	code: number;
	precipitationProbability: number | null;
	/** Stärkste Böe in km/h */
	windMax?: number | null;
};

/** Ab dieser Böe (km/h, Beaufort 8) bleibt Arbeit draußen liegen */
export const STORM_KMH = 62;

export function isStormy(day: OutdoorDay): boolean {
	return (day.windMax ?? 0) >= STORM_KMH;
}

/** Regen oder Sturm – nichts für den Kaninchenstall */
export function badOutdoor(day: OutdoorDay): boolean {
	return isRainy(day) || isStormy(day);
}

/**
 * Bester Tag für Arbeit draußen zwischen `from` und `to`: trocken und ohne Sturm, mit der
 * kleinsten Regenwahrscheinlichkeit (bei Gleichstand der frühere). Null, wenn keiner passt
 * oder die Vorhersage nicht so weit reicht.
 */
export function bestDay(days: OutdoorDay[], from: string, to: string): OutdoorDay | null {
	let best: OutdoorDay | null = null;
	for (const d of days) {
		if (d.date < from || d.date > to || badOutdoor(d)) continue;
		if (!best || (d.precipitationProbability ?? 0) < (best.precipitationProbability ?? 0)) best = d;
	}
	return best;
}

/**
 * Wetter-Tipp für eine Aufgabe mit Spielraum, die nicht bei Regen oder Sturm gemacht wird.
 * `later`: heute ist schlechtes Wetter – lieber an einem anderen Tag im Zeitfenster.
 */
export function weatherTip(
	days: OutdoorDay[],
	w: ChoreWindow,
	date: string
): { text: string; later: boolean } | null {
	const today = days.find((d) => d.date === date);
	if (!today) return null;
	const to = w.overdue ? w.until : w.end;
	if (badOutdoor(today)) {
		const why = isStormy(today) ? 'Sturm' : 'Regen';
		const best = bestDay(days, addDays(date, 1), to);
		return {
			text: best
				? `Heute ${why} – besser am ${weekdayOf(best.date).long}`
				: `Heute ${why} gemeldet`,
			later: true
		};
	}
	const coming = days.filter((d) => d.date > date && d.date <= to);
	return coming.some(badOutdoor)
		? { text: 'Heute passt das Wetter – danach Regen oder Sturm', later: false }
		: null;
}
