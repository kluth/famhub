/**
 * Gesundheit im Jahreslauf (P20b): Vorsorge für alle, Saison-Impfung, Zeckenstich-Nachschau,
 * Pollen- und Hitzetag-Schritte und der Gesundheitsbogen. Reine Logik.
 */
import { addDays } from './chores/schedule.js';
import { ageOn } from './greeting.js';

// ---------------------------------------------------------------------------
// Wiederkehrende Vorsorge (auch für Erwachsene)

export type RoutineCheck = {
	code: string;
	label: string;
	icon: string;
	/** Alle so viele Monate */
	everyMonths: number;
	/** Ab diesem Alter (Jahre) */
	fromAge: number;
	hint: string;
};

/** Übliche Abstände (gesetzliche Kassen) – nur Erinnerung, den Termin macht ihr */
export const ROUTINE_CHECKS: RoutineCheck[] = [
	{
		code: 'zahn',
		label: 'Zahnarzt-Kontrolle',
		icon: '🦷',
		everyMonths: 6,
		fromAge: 3,
		hint: 'Halbjährlich – fürs Bonusheft einmal im Jahr wichtig.'
	},
	{
		code: 'checkup',
		label: 'Check-up beim Hausarzt',
		icon: '🩺',
		everyMonths: 36,
		fromAge: 35,
		hint: 'Ab 35 alle drei Jahre.'
	},
	{
		code: 'haut',
		label: 'Hautkrebs-Screening',
		icon: '🔍',
		everyMonths: 24,
		fromAge: 35,
		hint: 'Ab 35 alle zwei Jahre.'
	},
	{
		code: 'augen',
		label: 'Augen prüfen lassen',
		icon: '👓',
		everyMonths: 24,
		fromAge: 40,
		hint: 'Ab 40 sinnvoll, alle ein bis zwei Jahre.'
	}
];

export function addMonthsDay(day: string, months: number): string {
	const [y, m, d] = day.split('-').map(Number);
	const total = y * 12 + (m - 1) + months;
	const ny = Math.floor(total / 12);
	const nm = (total % 12) + 1;
	const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
	return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export type RoutineState = {
	code: string;
	label: string;
	icon: string;
	hint: string;
	lastOn: string | null;
	dueOn: string | null;
	state: 'never' | 'due' | 'soon' | 'ok';
};

/** Was steht für diese Person an? Nur Untersuchungen, die zum Alter passen. */
export function routineChecks(
	birthday: string | null,
	done: Record<string, string | null>,
	today: string
): RoutineState[] {
	const age = ageOn(birthday, today);
	return ROUTINE_CHECKS.filter((c) => (age ?? 99) >= c.fromAge).map((c) => {
		const lastOn = done[c.code] ?? null;
		const dueOn = lastOn ? addMonthsDay(lastOn, c.everyMonths) : null;
		const state = !dueOn
			? 'never'
			: dueOn <= today
				? 'due'
				: dueOn <= addDays(today, 30)
					? 'soon'
					: 'ok';
		return { code: c.code, label: c.label, icon: c.icon, hint: c.hint, lastOn, dueOn, state };
	});
}

// ---------------------------------------------------------------------------
// Saison-Impfung (Grippe im Herbst)

/** Ab diesem Alter empfiehlt die STIKO die jährliche Grippe-Impfung */
export const FLU_AGE = 60;

/** Herbst-Hinweis: Oktober und November, für alle ab 60 und wer es eingeschaltet hat */
export function fluSeason(today: string): boolean {
	const m = Number(today.slice(5, 7));
	return m === 10 || m === 11;
}

export function fluDue(
	birthday: string | null,
	optIn: boolean,
	lastFlu: string | null,
	today: string
): boolean {
	if (!fluSeason(today)) return false;
	const age = ageOn(birthday, today);
	if (!optIn && (age === null || age < FLU_AGE)) return false;
	// Diese Saison schon geimpft? (ab 1. August zählt die neue Saison)
	const seasonStart = `${today.slice(0, 4)}-08-01`;
	return !lastFlu || lastFlu < seasonStart;
}

// ---------------------------------------------------------------------------
// Zeckenstich

/** Nach dem Stich: so viele Tage später die Stelle ansehen (Wanderröte bis etwa 4 Wochen) */
export const TICK_CHECK_DAYS = [7, 14, 28];

export function tickChecks(biteOn: string): string[] {
	return TICK_CHECK_DAYS.map((d) => addDays(biteOn, d));
}

/** Heute nachsehen? Gibt die Nummer der Nachschau zurück (1–3) oder null */
export function tickCheckToday(biteOn: string, today: string): number | null {
	const i = tickChecks(biteOn).indexOf(today);
	return i >= 0 ? i + 1 : null;
}

export const TICK_TEXT =
	'Stelle ansehen: Rötung, die größer wird (Wanderröte)? Dann zur Ärztin. Fieber oder Gliederschmerzen auch.';

// ---------------------------------------------------------------------------
// Pollen- und Hitzetage

export const DEFAULT_POLLEN_STEPS = [
	'Abends Haare waschen',
	'Wäsche drinnen trocknen',
	'Morgens Fenster zu, abends lüften',
	'Kleidung nicht im Schlafzimmer ausziehen'
];

export const DEFAULT_HEAT_STEPS = [
	'Viel trinken – Wasserflaschen bereitstellen',
	'Morgens lüften, dann Rollläden runter',
	'Mittags drinnen bleiben, Sport auf abends',
	'Sonnencreme und Kappe'
];

export const MAX_STEPS = 8;

/** Eine Zeile je Schritt; leer → Standard */
export function parseSteps(text: string): string[] {
	return text
		.split(/\r?\n/)
		.map((l) => l.replace(/^[-•*\s]+/, '').trim())
		.filter(Boolean)
		.map((l) => l.slice(0, 80))
		.slice(0, MAX_STEPS);
}

/** Heuschnupfen-Tagebuch: „Heuschnupfen leicht/mittel/stark“ */
export const HAYFEVER_LEVELS = ['leicht', 'mittel', 'stark'] as const;
export type HayfeverLevel = (typeof HAYFEVER_LEVELS)[number];
export const HAYFEVER_PREFIX = 'Heuschnupfen';

export function hayfeverLevel(text: string | null): number | null {
	const m = /^Heuschnupfen (leicht|mittel|stark)/.exec(text ?? '');
	return m ? HAYFEVER_LEVELS.indexOf(m[1] as HayfeverLevel) + 1 : null;
}

// ---------------------------------------------------------------------------
// Gesundheitsbogen (Klassenfahrt, Schulanmeldung, Ferienlager)

export type SheetInput = {
	name: string;
	birthday: string | null;
	allergies: string[];
	healthNotes: string | null;
	medications: { name: string; dose: string | null; times: string[]; asNeeded: boolean }[];
	vaccinations: { name: string; givenOn: string | null }[];
	contacts: { name: string; phone: string; kind: string }[];
};

const de = (day: string | null) =>
	day ? `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}` : '–';

/** Als Text zum Kopieren oder Ausdrucken */
export function healthSheet(s: SheetInput): string {
	const lines = [
		`Gesundheitsbogen ${s.name}`,
		`Geboren: ${de(s.birthday)}`,
		'',
		`Allergien: ${s.allergies.length ? s.allergies.join(', ') : 'keine bekannt'}`,
		`Hinweise: ${s.healthNotes?.trim() || 'keine'}`,
		'',
		'Medikamente:'
	];
	if (!s.medications.length) lines.push('– keine');
	for (const m of s.medications) {
		lines.push(
			`– ${m.name}${m.dose ? ` (${m.dose})` : ''}: ${m.asNeeded ? 'bei Bedarf' : m.times.join(', ')}`
		);
	}
	lines.push('', 'Impfungen:');
	const given = s.vaccinations.filter((v) => v.givenOn);
	if (!given.length) lines.push('– siehe Impfpass');
	for (const v of given) lines.push(`– ${v.name}: ${de(v.givenOn)}`);
	lines.push('', 'Im Notfall erreichbar:');
	if (!s.contacts.length) lines.push('– bitte ergänzen');
	for (const c of s.contacts) lines.push(`– ${c.name}: ${c.phone}`);
	return lines.join('\n');
}
