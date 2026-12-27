/**
 * Wer fehlt, fehlt überall (P7): Rotationen überspringen, Einspringer, eingefrorene
 * Gewohnheiten, Krankmeldung und Kinderkrankentage. Reine Funktionen, ohne Datenbank.
 */
import { addDays, assigneesFor, isoWeekday, type ChoreRule } from '#lib/chores/schedule.js';
import type { AbsenceLike } from '#lib/escort.js';

/** Bonus fürs Einspringen, wenn nichts eingestellt ist */
export const DEFAULT_STAND_IN_BONUS = 2;
export const MAX_STAND_IN_BONUS = 50;
/** Kinderkrankentage je Kind und Elternteil – nur ein Richtwert, einstellbar */
export const DEFAULT_SICK_DAY_LIMIT = 15;

export type Assignee = {
	/** Wer ist heute dran (null: jeder darf) */
	memberId: string | null;
	/** Springt ein für … (die eigentlich eingeteilte Person fehlt) */
	standInFor: string | null;
};

/**
 * Rotierende Aufgabe: Fehlt die eingeteilte Person, ist die nächste in der Reihe dran
 * (Einspringer). Fehlen alle, bleibt es bei der eingeteilten Person.
 */
export function assigneeOn(
	rule: ChoreRule,
	date: string,
	absent: ReadonlySet<string>
): Assignee | null {
	if (rule.assignment !== 'rotating') return null;
	const base = assigneesFor(rule, date)[0] ?? null;
	if (!base || !absent.has(base)) return { memberId: base, standInFor: null };
	const ids = rule.assigneeIds;
	const at = ids.indexOf(base);
	for (let k = 1; k < ids.length; k++) {
		const id = ids[(at + k) % ids.length];
		if (!absent.has(id)) return { memberId: id, standInFor: base };
	}
	return { memberId: base, standInFor: null };
}

/** Tage im Zeitraum [from, to], an denen `memberId` fehlt */
export function absentDays(
	absences: AbsenceLike[],
	memberId: string,
	from: string,
	to: string
): Set<string> {
	const out = new Set<string>();
	for (const a of absences) {
		if (a.memberId !== memberId) continue;
		const start = a.fromDay > from ? a.fromDay : from;
		const end = a.toDay < to ? a.toDay : to;
		for (let d = start; d <= end; d = addDays(d, 1)) out.add(d);
	}
	return out;
}

/** Krank-Tage (Mo–Fr) eines Kindes in einem Jahr, ohne die Tage in `skip` (z. B. Feiertage) */
export function sickWeekdays(
	absences: AbsenceLike[],
	memberId: string,
	year: number,
	skip: (day: string) => boolean = () => false
): number {
	const days = absentDays(
		absences.filter((a) => a.reason === 'sick'),
		memberId,
		`${year}-01-01`,
		`${year}-12-31`
	);
	return [...days].filter((d) => isoWeekday(d) <= 5 && !skip(d)).length;
}

function germanDate(day: string): string {
	return `${Number(day.slice(8, 10))}.${Number(day.slice(5, 7))}.${day.slice(0, 4)}`;
}

/**
 * Text für die Krankmeldung am Morgen (an Schule/Kita) oder die Entschuldigung danach.
 * Bewusst schlicht – die Eltern passen ihn an, bevor sie ihn schicken.
 */
export function excuseText(opts: {
	kind: 'today' | 'excuse';
	child: string;
	from: string;
	to: string;
	/** Anrede, z. B. „Frau Berg“ – leer: allgemein */
	toName?: string;
	signer: string;
	group?: string;
}): { subject: string; body: string } {
	const hello = opts.toName ? `Guten Tag ${opts.toName},` : 'Guten Tag,';
	const who = opts.group ? `${opts.child} (${opts.group})` : opts.child;
	const range =
		opts.from === opts.to
			? `am ${germanDate(opts.from)}`
			: `vom ${germanDate(opts.from)} bis ${germanDate(opts.to)}`;
	if (opts.kind === 'today') {
		return {
			subject: `Krankmeldung ${opts.child}`,
			body: `${hello}\n\n${who} ist krank und kann ${range} leider nicht kommen.\n\nViele Grüße\n${opts.signer}`
		};
	}
	return {
		subject: `Entschuldigung ${opts.child}`,
		body: `${hello}\n\nhiermit entschuldige ich das Fehlen von ${who} ${range} wegen Krankheit.\n\nMit freundlichen Grüßen\n${opts.signer}`
	};
}

export type StayHomeOption = {
	memberId: string;
	name: string;
	/** Termine an dem Tag (nur Anzahl – frei/belegt) */
	busy: number;
	/** Schon genommene Kinderkrankentage in diesem Jahr */
	used: number;
};

/**
 * „Wer bleibt morgen zu Hause?“ – wer weniger Termine hat; bei Gleichstand, wer weniger
 * Kinderkrankentage genommen hat. Nur ein Vorschlag mit Begründung.
 */
export function whoStaysHome(
	options: StayHomeOption[]
): { pick: StayHomeOption; why: string } | null {
	if (options.length === 0) return null;
	const sorted = [...options].sort((a, b) => a.busy - b.busy || a.used - b.used);
	const pick = sorted[0];
	const other = sorted[1];
	if (!other) return { pick, why: `${pick.name} ist als einziges Elternteil eingetragen.` };
	const terms = (n: number) =>
		n === 0 ? 'keine Termine' : n === 1 ? 'einen Termin' : `${n} Termine`;
	if (pick.busy < other.busy) {
		return {
			pick,
			why: `${pick.name} hat ${terms(pick.busy)}, ${other.name} ${terms(other.busy)}.`
		};
	}
	if (pick.used < other.used) {
		return {
			pick,
			why: `Beide haben ${terms(pick.busy)}; ${pick.name} hat erst ${pick.used} Kinderkrankentage genommen, ${other.name} ${other.used}.`
		};
	}
	return { pick, why: `Beide haben ${terms(pick.busy)} – ihr entscheidet.` };
}
