/**
 * Wer bringt, wer holt ab: fester Wochenplan je Kind und Ausnahmen für einzelne Tage.
 * Reine Logik ohne Datenbank.
 */
import { dayNumber, weekStart, isoWeekday } from '#lib/chores/schedule.js';

export const ESCORT_KINDS = ['bring', 'pick'] as const;
export type EscortKind = (typeof ESCORT_KINDS)[number];

export const ESCORT_LABELS: Record<EscortKind, string> = { bring: 'Bringen', pick: 'Abholen' };
export const ESCORT_ICONS: Record<EscortKind, string> = { bring: '🚸', pick: '🏠' };

export type EscortPlanLike = {
	memberId: string;
	weekday: number;
	kind: string;
	/** null: Fahrer ohne Konto in `driver` (P16) */
	escortId: string | null;
	driver?: string | null;
	/** Fahrgemeinschaft im Wechsel (P16): in B-Wochen fährt diese Person bzw. dieser Fahrer */
	altEscortId?: string | null;
	altDriver?: string | null;
	time: string;
};

export type EscortChangeLike = {
	memberId: string;
	day: string;
	kind: string;
	status: string;
	escortId: string | null;
	/** Fahrer ohne Konto (P16) */
	driver?: string | null;
	/** Wohin („Arzt“), bei Fahrdiensten */
	note?: string | null;
	/** Sondertag: andere Uhrzeit als geplant */
	time?: string | null;
	/** Gilt auch an freien Tagen – Ferienprogramm (P21c) */
	holiday?: boolean;
};

export type EscortStatus = 'planned' | 'taken' | 'open' | 'off';

export type EscortEntry = {
	memberId: string;
	kind: EscortKind;
	day: string;
	status: EscortStatus;
	escortId: string | null;
	/** Fahrer ohne Konto (Fahrgemeinschaft, Nachbarin), wenn escortId fehlt */
	driver: string | null;
	note: string | null;
	time: string;
};

export function isEscortKind(value: unknown): value is EscortKind {
	return value === 'bring' || value === 'pick';
}

/**
 * Was gilt an einem Tag? Eine Ausnahme schlägt den Plan. null: weder geplant noch geändert
 * (an dem Tag muss niemand).
 */
export function resolveEscort(
	plan: EscortPlanLike[],
	changes: EscortChangeLike[],
	memberId: string,
	day: string,
	kind: EscortKind
): EscortEntry | null {
	const planned = plan.find(
		(p) => p.memberId === memberId && p.kind === kind && p.weekday === isoWeekday(day)
	);
	const change = changes.find((c) => c.memberId === memberId && c.kind === kind && c.day === day);
	const time = change?.time || planned?.time || '';
	const note = change?.note || null;
	const base = { memberId, kind, day, time, note };
	if (change) {
		if (change.status === 'taken' && (change.escortId || change.driver)) {
			return {
				...base,
				status: 'taken',
				escortId: change.escortId,
				driver: change.escortId ? null : (change.driver ?? null)
			};
		}
		if (change.status === 'off') return { ...base, status: 'off', escortId: null, driver: null };
		return { ...base, status: 'open', escortId: null, driver: null };
	}
	if (!planned || (!planned.escortId && !planned.driver)) return null;
	const alt = weekLetter(day) === 'B' && (planned.altEscortId || planned.altDriver);
	const escortId = alt ? (planned.altEscortId ?? null) : planned.escortId;
	const driver = alt ? (planned.altDriver ?? null) : (planned.driver ?? null);
	return { ...base, status: 'planned', escortId, driver: escortId ? null : driver };
}

/**
 * Wochenwechsel für Fahrgemeinschaften (P16): Wochen werden seit dem 1.1.1970 durchgezählt,
 * gerade = A-Woche, ungerade = B-Woche. Anders als die Kalenderwoche wechselt das auch über
 * Jahre mit 53 Wochen sauber ab.
 */
export function weekLetter(day: string): 'A' | 'B' {
	return Math.floor(dayNumber(weekStart(day)) / 7) % 2 === 0 ? 'A' : 'B';
}

/** Alle Einträge eines Tages für die Kinder; freie Kinder (Ferien, krank) fallen weg */
export function escortDay(
	childIds: string[],
	plan: EscortPlanLike[],
	changes: EscortChangeLike[],
	day: string,
	free: Set<string> = new Set()
): EscortEntry[] {
	const out: EscortEntry[] = [];
	for (const id of childIds) {
		// Freie Kinder: nur, was ausdrücklich auch in den Ferien gilt (Ferienprogramm)
		const own = free.has(id)
			? changes.filter((c) => c.holiday && c.memberId === id && c.day === day)
			: changes;
		if (free.has(id) && !own.length) continue;
		for (const kind of ESCORT_KINDS) {
			const e = resolveEscort(free.has(id) ? [] : plan, own, id, day, kind);
			if (e) out.push(e);
		}
	}
	return out;
}

/** Wer fährt? Familienmitglied über `nameOf`, sonst der Fahrer ohne Konto */
export function escortName(
	e: { escortId: string | null; driver?: string | null },
	nameOf: (id: string) => string
): string | null {
	return e.escortId ? nameOf(e.escortId) : (e.driver ?? null);
}

/**
 * Wer wird begleitet? Alle Kinder und dazu jede Person, für die ein Plan oder ein Fahrdienst
 * eingetragen ist (Oma zum Arzt, P16).
 */
export function passengerIds(
	people: { id: string; role: string }[],
	plan: { memberId: string }[],
	changes: { memberId: string }[]
): string[] {
	const extra = new Set([...plan, ...changes].map((p) => p.memberId));
	return people.filter((p) => p.role === 'child' || extra.has(p.id)).map((p) => p.id);
}

// ── Fahrer ohne Konto (P16) ────────────────────────────────────────────────

export const MAX_DRIVERS = 12;
export const DRIVER_MAX = 40;
/** Auswahlwert eines Fahrers ohne Konto: „ext:Familie Kaya“ */
export const DRIVER_PREFIX = 'ext:';

/** Eine Zeile je Fahrer; doppelte (Groß-/Kleinschreibung egal) und leere fallen weg */
export function parseDrivers(text: string): string[] {
	const out: string[] = [];
	for (const raw of text.split('\n')) {
		const name = raw.replace(/\s+/g, ' ').trim().slice(0, DRIVER_MAX);
		if (name && !out.some((o) => o.toLowerCase() === name.toLowerCase())) out.push(name);
	}
	return out.slice(0, MAX_DRIVERS);
}

/**
 * Auswahl „wer fährt?“ lesen: Mitglieds-ID oder „ext:Name“ aus der Fahrerliste.
 * null: niemand gewählt; undefined: unbekannt.
 */
export function parseEscortChoice(
	value: string,
	memberIds: Set<string>,
	drivers: string[]
): { escortId: string | null; driver: string | null } | null | undefined {
	if (!value) return null;
	if (value.startsWith(DRIVER_PREFIX)) {
		const name = value.slice(DRIVER_PREFIX.length);
		return drivers.includes(name) ? { escortId: null, driver: name } : undefined;
	}
	return memberIds.has(value) ? { escortId: value, driver: null } : undefined;
}

/** Lücken: niemand übernimmt */
export function escortGaps(entries: EscortEntry[]): EscortEntry[] {
	return entries.filter((e) => e.status === 'open');
}

const WEEKDAY = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export function shortDay(day: string): string {
	return `${WEEKDAY[isoWeekday(day) - 1]} ${Number(day.slice(8, 10))}.${Number(day.slice(5, 7))}.`;
}

const VERB: Record<EscortKind, string> = { bring: 'bringen', pick: 'abholen' };

/** „Papa bringt Lina um 7:30“ / „Mama holt Lina ab“ */
export function escortSentence(
	escort: string,
	child: string,
	kind: EscortKind,
	time: string
): string {
	const at = time ? ` um ${Number(time.slice(0, 2))}:${time.slice(3)}` : '';
	return kind === 'bring' ? `${escort} bringt ${child}${at}` : `${escort} holt ${child}${at} ab`;
}

/** Push an die anderen Eltern, wenn jemand nicht kann */
export function askNotice(who: string, child: string, kind: EscortKind, day: string) {
	return {
		title: `🙋 Wer kann ${child} ${VERB[kind]}?`,
		body: `${who} kann am ${shortDay(day)} nicht. Tippen zum Übernehmen.`
	};
}

/** Abends: morgen fehlt noch jemand */
export function gapNotice(child: string, kind: EscortKind, day: string, time: string) {
	return {
		title: `⚠️ Morgen: niemand zum ${kind === 'bring' ? 'Bringen' : 'Abholen'}`,
		body: `${child} am ${shortDay(day)}${time ? ` um ${time}` : ''} – wer übernimmt?`
	};
}

export function takenNotice(who: string, child: string, kind: EscortKind, day: string) {
	return {
		title: `✅ ${who} übernimmt`,
		body: `${child} ${VERB[kind]} am ${shortDay(day)}`
	};
}

export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Ohne Uhrzeit gilt das Bringen ab mittags, das Abholen ab abends als erledigt */
const DONE_WITHOUT_TIME: Record<EscortKind, string> = { bring: '12:00', pick: '18:00' };

/**
 * Wer bekommt jetzt Punkte? Einträge, die jemand übernommen hat und deren Zeit vorbei ist
 * (frühere Tage immer). Offene oder ausfallende Einträge zählen nicht.
 */
export function escortsDone(entries: EscortEntry[], today: string, hm: string): EscortEntry[] {
	return entries.filter(
		(e) =>
			(e.status === 'planned' || e.status === 'taken') &&
			!!e.escortId &&
			e.day <= today &&
			(e.day < today || hm >= (e.time || DONE_WITHOUT_TIME[e.kind]))
	);
}

/** Begründung im Punktekonto: „🚸 Lina gebracht“ / „🏠 Lina abgeholt“ */
export function escortReason(child: string, kind: EscortKind): string {
	return `${ESCORT_ICONS[kind]} ${child} ${kind === 'bring' ? 'gebracht' : 'abgeholt'}`;
}

// ── Fällt aus: krank, Urlaub, Kita zu ───────────────────────────────────────

export const ABSENCE_REASONS = {
	sick: { icon: '🤒', label: 'krank' },
	vacation: { icon: '🧳', label: 'Urlaub' },
	closed: { icon: '🏫', label: 'Kita/Schule zu' },
	off: { icon: '🏠', label: 'frei' },
	away: { icon: '✈️', label: 'unterwegs' }
} as const;

/** Gründe für Erwachsene (P16): „Kita zu“ passt nicht */
export const ADULT_REASONS = ['sick', 'away', 'vacation', 'off'] as const;
export type AbsenceReason = keyof typeof ABSENCE_REASONS;

export function isAbsenceReason(value: unknown): value is AbsenceReason {
	return typeof value === 'string' && Object.hasOwn(ABSENCE_REASONS, value);
}

export type AbsenceLike = { memberId: string; fromDay: string; toDay: string; reason: string };

/** Wer fällt an dem Tag aus – und warum („🤒 krank“) */
export function absentOn(absences: AbsenceLike[], day: string): Map<string, string> {
	const out = new Map<string, string>();
	for (const a of absences) {
		if (a.fromDay > day || a.toDay < day || out.has(a.memberId)) continue;
		const r = isAbsenceReason(a.reason) ? ABSENCE_REASONS[a.reason] : ABSENCE_REASONS.off;
		out.set(a.memberId, `${r.icon} ${r.label}`);
	}
	return out;
}

// ── Erwachsene abwesend (P16) ───────────────────────────────────────────────

/**
 * Bringen/Abholen, das eine abwesende Person übernehmen sollte: geplant (ohne Ausnahme) oder
 * schon von ihr übernommen. Freie Kinder (Ferien, krank) fallen weg.
 */
export function slotsOf(
	adultId: string,
	childIds: string[],
	plan: EscortPlanLike[],
	changes: EscortChangeLike[],
	days: string[],
	freeOn: (day: string) => Set<string> = () => new Set()
): EscortEntry[] {
	return days.flatMap((day) =>
		escortDay(childIds, plan, changes, day, freeOn(day)).filter(
			(e) => e.escortId === adultId && (e.status === 'planned' || e.status === 'taken')
		)
	);
}

/** Mitteilung an die anderen Eltern: wer fehlt, was ist offen oder wer übernimmt */
export function awayNotice(
	name: string,
	reason: string,
	from: string,
	to: string,
	slots: number,
	standIn: string | null
) {
	const r = isAbsenceReason(reason) ? ABSENCE_REASONS[reason] : ABSENCE_REASONS.off;
	const when = from === to ? `am ${shortDay(from)}` : `${shortDay(from)} – ${shortDay(to)}`;
	const body = !slots
		? 'Bringen und Abholen sind davon nicht betroffen.'
		: standIn
			? `${standIn} übernimmt Bringen und Abholen (${slots}×).`
			: `${slots}× Bringen oder Abholen ist jetzt offen – bitte übernehmen.`;
	return { title: `${r.icon} ${name} ist ${when} ${r.label}`, body };
}

/** Noch so oft schlafen, bis jemand am Tag nach `toDay` wieder da ist */
export function sleepsUntilBack(today: string, toDay: string): number {
	const ms = Date.parse(toDay + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z');
	return Math.max(0, Math.round(ms / 86_400_000) + 1);
}

const LONG_DAY = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

/**
 * „Wo ist Mama?“ kindgerecht: warum weg, und wie oft noch schlafen. Ohne Eintrag: null.
 */
export function whereIsText(
	name: string,
	absence: { reason: string; toDay: string; note?: string | null } | null,
	today: string
): string | null {
	if (!absence) return null;
	const what =
		absence.reason === 'sick'
			? `${name} ist krank und ruht sich aus.`
			: absence.reason === 'away'
				? `${name} ist unterwegs${absence.note ? ` – ${absence.note}` : ''}.`
				: absence.reason === 'vacation'
					? `${name} hat Urlaub${absence.note ? ` – ${absence.note}` : ''}.`
					: `${name} hat heute frei.`;
	if (absence.reason === 'sick' || absence.reason === 'off') return what;
	const sleeps = sleepsUntilBack(today, absence.toDay);
	const back = LONG_DAY[isoWeekday(addDay(absence.toDay)) - 1];
	const when =
		sleeps <= 1
			? `Noch einmal schlafen, dann ist ${name} wieder da.`
			: `Noch ${sleeps}-mal schlafen, dann ist ${name} wieder da – am ${back}.`;
	return `${what} ${when}`;
}

function addDay(day: string): string {
	return new Date(Date.parse(day + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);
}

/** Abendbericht-Text für Eltern unterwegs */
export function reportText(input: {
	chores: { name: string; count: number }[];
	escorts: { child: string; kind: 'bring' | 'pick'; by: string }[];
	doses: { given: number; due: number };
}): string | null {
	const parts: string[] = [];
	for (const c of input.chores.filter((x) => x.count > 0)) {
		parts.push(`${c.name}: ${c.count} ${c.count === 1 ? 'Aufgabe' : 'Aufgaben'} erledigt`);
	}
	for (const e of input.escorts) {
		parts.push(`${e.child} ${e.kind === 'bring' ? 'gebracht' : 'abgeholt'} von ${e.by}`);
	}
	if (input.doses.due > 0)
		parts.push(`Medizin ${input.doses.given} von ${input.doses.due} gegeben`);
	return parts.length ? parts.join(' · ') : null;
}

/** Antwort auf „Ben hat heute um halb zwölf aus“ (P21c) */
export function earlyText(
	child: string,
	time: string,
	offset: number,
	free: string[],
	parents: number
): string {
	const when = offset === 0 ? 'heute' : offset === 1 ? 'morgen' : 'an dem Tag';
	const at = time.replace(/^0/, '');
	const head = `Okay, ${child} hat ${when} schon um ${at} Schluss – das Abholen ist umgelegt.`;
	if (free.length === 1) return `${head} Frei wäre ${free[0]}. Ich frage nach.`;
	if (free.length > 1) {
		return `${head} Frei wären ${free.slice(0, -1).join(', ')} und ${free.at(-1)}. Ich frage nach.`;
	}
	return parents
		? `${head} Laut Kalender sind alle Eltern verplant – vielleicht kann Oma oder die Fahrgemeinschaft? Ich gebe euch Bescheid.`
		: `${head} Wer holt ab?`;
}
