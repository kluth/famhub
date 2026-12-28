/**
 * Zeitprofile (P8): Aufstehzeit und Schlafenszeit je Kind hängen davon ab, ob Schule ist.
 * In den Ferien (und an Feiertagen, im Urlaub) gelten eigene Zeiten, krank gibt es keine Ampel,
 * vor dem ersten Schultag gleitet die Zeit in Schritten zurück, und einzelne Tage können eine
 * Ausnahme haben („Ben darf morgen bis 9 schlafen“).
 */
import { addDays, isoWeekday } from '#lib/chores/schedule.js';

/** Schultag, normales Wochenende, freier Tag (Ferien, Feiertag, Urlaub) oder krank */
export type DayKind = 'school' | 'weekend' | 'free' | 'sick';

export type TimeProfile = {
	/** Aufstehzeit je Wochentag Mo–So (HH:MM, leer = keine Ampel) */
	wakeTimes: string[];
	/** Aufstehzeit an freien Werktagen (null: wie sonst an diesem Wochentag) */
	holidayWake: string | null;
	bedtime: string | null;
	/** Schlafenszeit vor einem freien Tag (null: wie sonst) */
	holidayBedtime: string | null;
	/** So viele Tage vor dem ersten Schultag gleiten die Zeiten zurück (0: aus) */
	easeDays: number;
};

export type TimeException = { day: string; which: 'wake' | 'bed'; time: string };

export const MAX_EASE_DAYS = 7;
const TIME = /^\d{2}:\d{2}$/;

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toHm = (m: number) => {
	const v = ((Math.round(m) % 1440) + 1440) % 1440;
	return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
};

/** Zwischen zwei Uhrzeiten, auf 5 Minuten gerundet (Anteil 0 = from, 1 = to) */
export function between(from: string, to: string, share: number): string {
	const m = toMin(from) + (toMin(to) - toMin(from)) * share;
	return toHm(Math.round(m / 5) * 5);
}

/** In wie vielen Tagen ist der nächste Schultag (1 = morgen)? Infinity, wenn nicht in `limit` Tagen. */
export function nextSchoolIn(day: string, kindOf: (day: string) => DayKind, limit: number): number {
	for (let i = 1; i <= limit; i++) if (kindOf(addDays(day, i)) === 'school') return i;
	return Infinity;
}

/** Anteil der Rückkehr zur Schulzeit: bei 3 Tagen Eingewöhnung ¼, ½, ¾ */
function easeShare(n: number, easeDays: number) {
	return n <= easeDays ? (easeDays - n + 1) / (easeDays + 1) : 0;
}

function exceptionFor(list: TimeException[], day: string, which: TimeException['which']) {
	return list.find((e) => e.day === day && e.which === which)?.time ?? null;
}

/** Aufstehzeit an `day` ('' = keine Ampel) */
export function wakeOn(
	p: TimeProfile,
	day: string,
	kindOf: (day: string) => DayKind,
	exceptions: TimeException[] = []
): string {
	const own = exceptionFor(exceptions, day, 'wake');
	if (own) return own;
	const kind = kindOf(day);
	if (kind === 'sick') return '';
	const wd = isoWeekday(day);
	const usual = p.wakeTimes[wd - 1] ?? '';
	if (kind !== 'free') return usual;
	const base = (wd <= 5 ? p.holidayWake || usual : usual || p.holidayWake) ?? '';
	// Ohne eigene Ferienzeit bleibt alles, wie es war (kein Gleiten am Ferien-Sonntag)
	if (!base || !p.holidayWake) return base;
	const n = nextSchoolIn(day, kindOf, p.easeDays);
	if (!Number.isFinite(n)) return base;
	const target = p.wakeTimes[isoWeekday(addDays(day, n)) - 1];
	if (!target || !TIME.test(target) || target >= base) return base;
	return between(base, target, easeShare(n, p.easeDays));
}

/** Schlafenszeit am Abend von `day` (null: keine) – richtet sich nach dem nächsten Morgen */
export function bedtimeOn(
	p: TimeProfile,
	day: string,
	kindOf: (day: string) => DayKind,
	exceptions: TimeException[] = []
): string | null {
	const own = exceptionFor(exceptions, day, 'bed');
	if (own) return own;
	if (!p.bedtime) return null;
	const tomorrow = addDays(day, 1);
	if (kindOf(tomorrow) !== 'free' || !p.holidayBedtime) return p.bedtime;
	const n = nextSchoolIn(tomorrow, kindOf, p.easeDays);
	if (!Number.isFinite(n) || p.holidayBedtime <= p.bedtime) return p.holidayBedtime;
	return between(p.holidayBedtime, p.bedtime, easeShare(n, p.easeDays));
}

/**
 * Für das Tablet, das die Ampel minütlich selbst rechnet: Aufstehzeiten der nächsten 7 Tage,
 * an der Stelle ihres Wochentags (Mo–So). So bleibt `ampelState` unverändert.
 */
export function effectiveWakeTimes(
	p: TimeProfile,
	today: string,
	kindOf: (day: string) => DayKind,
	exceptions: TimeException[] = []
): string[] {
	const out = Array<string>(7).fill('');
	for (let i = 0; i < 7; i++) {
		const day = addDays(today, i);
		out[isoWeekday(day) - 1] = wakeOn(p, day, kindOf, exceptions);
	}
	return out;
}

/** Art des Tages für ein Kind */
export function dayKind(day: string, free: boolean, sick: boolean): DayKind {
	if (sick) return 'sick';
	if (free) return 'free';
	return isoWeekday(day) <= 5 ? 'school' : 'weekend';
}

/** „Mo 6:30“ / „morgen 9:00“ für Antworten */
export function clockText(time: string): string {
	return `${Number(time.slice(0, 2))}:${time.slice(3)} Uhr`;
}
