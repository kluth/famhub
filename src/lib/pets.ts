/**
 * Haustiere (P20c): eigene Art in der Familie – mit Tagesablauf (Füttern, Gassi), Impfungen und
 * Tierarzt, Tiersitter-Zettel. Haustiere werden nie angesprochen oder begrüßt. Reine Logik.
 */
import { addMonthsDay } from './health-year.js';

export const PET_SPECIES = {
	hund: { label: 'Hund', icon: '🐕' },
	katze: { label: 'Katze', icon: '🐈' },
	kaninchen: { label: 'Kaninchen', icon: '🐇' },
	meerschwein: { label: 'Meerschweinchen', icon: '🐹' },
	vogel: { label: 'Vogel', icon: '🐦' },
	fisch: { label: 'Fische', icon: '🐟' },
	andere: { label: 'Anderes Tier', icon: '🐾' }
} as const;
export type PetSpecies = keyof typeof PET_SPECIES;

export function isPetSpecies(v: unknown): v is PetSpecies {
	return typeof v === 'string' && Object.hasOwn(PET_SPECIES, v);
}

/** Vorschlag für den Tagesablauf je Tierart */
export const ROUTINE_SUGGESTIONS: Record<PetSpecies, string[]> = {
	hund: ['07:00 Gassi', '07:30 Füttern', '12:30 Gassi', '17:30 Füttern', '21:30 Gassi'],
	katze: ['07:00 Füttern', '18:00 Füttern', '20:00 Katzenklo'],
	kaninchen: ['07:30 Füttern und Wasser', '18:00 Frisches Grün'],
	meerschwein: ['07:30 Füttern und Wasser', '18:00 Frisches Gemüse'],
	vogel: ['08:00 Füttern und Wasser'],
	fisch: ['08:00 Füttern'],
	andere: ['08:00 Füttern']
};

/** Vorsorge je Tierart: Titel und Abstand in Monaten */
export const CARE_SUGGESTIONS: Record<PetSpecies, { title: string; months: number }[]> = {
	hund: [
		{ title: 'Impfung', months: 12 },
		{ title: 'Entwurmung', months: 3 },
		{ title: 'Zecken- und Flohschutz', months: 3 }
	],
	katze: [
		{ title: 'Impfung', months: 12 },
		{ title: 'Entwurmung', months: 3 }
	],
	kaninchen: [{ title: 'Impfung (RHD/Myxomatose)', months: 12 }],
	meerschwein: [{ title: 'Krallen schneiden', months: 2 }],
	vogel: [{ title: 'Tierarzt-Kontrolle', months: 12 }],
	fisch: [{ title: 'Filter reinigen', months: 1 }],
	andere: [{ title: 'Tierarzt-Kontrolle', months: 12 }]
};

export type RoutineSlot = { time: string; task: string };

/** „07:30 Füttern“ je Zeile → sortierte Liste; Unlesbares fällt weg, höchstens 10 */
export function parseRoutine(text: string): RoutineSlot[] {
	const out: RoutineSlot[] = [];
	for (const line of text.split(/\r?\n/)) {
		const m = /^\s*(\d{1,2})[:.](\d{2})\s*(?:Uhr)?\s*[-–:]?\s*(.+?)\s*$/.exec(line);
		if (!m) continue;
		const h = Number(m[1]);
		const min = Number(m[2]);
		if (h > 23 || min > 59) continue;
		out.push({ time: `${String(h).padStart(2, '0')}:${m[2]}`, task: m[3].slice(0, 40) });
	}
	return out.sort((a, b) => a.time.localeCompare(b.time)).slice(0, 10);
}

export function formatRoutine(slots: RoutineSlot[]): string {
	return slots.map((s) => `${s.time} ${s.task}`).join('\n');
}

/** Als Datenbank-Text: „07:30 Füttern“ */
export const slotKey = (s: RoutineSlot) => `${s.time} ${s.task}`;

export function slotFromKey(key: string): RoutineSlot | null {
	return parseRoutine(key)[0] ?? null;
}

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * Was gerade dran ist: offen und von 30 Minuten vorher bis 2 Stunden danach.
 * `late` ab 30 Minuten über der Zeit.
 */
export function dueSlots(
	slots: RoutineSlot[],
	done: string[],
	now: string
): (RoutineSlot & { late: boolean })[] {
	const n = minutes(now);
	return slots
		.filter((s) => !done.includes(slotKey(s)))
		.filter((s) => n >= minutes(s.time) - 30 && n <= minutes(s.time) + 120)
		.map((s) => ({ ...s, late: n > minutes(s.time) + 30 }));
}

export type PetCareLike = {
	title: string;
	lastOn: string | null;
	months: number | null;
	dueOn: string | null;
};
export type PetCareState = 'due' | 'soon' | 'ok' | 'unknown';

/** Nächster Termin: fest eingetragen oder zuletzt + Abstand */
export function nextCare(c: PetCareLike): string | null {
	if (c.dueOn) return c.dueOn;
	if (c.lastOn && c.months) return addMonthsDay(c.lastOn, c.months);
	return null;
}

export function petCareState(c: PetCareLike, today: string): PetCareState {
	const next = nextCare(c);
	if (!next) return 'unknown';
	if (next <= today) return 'due';
	if (next <= addMonthsDay(today, 1)) return 'soon';
	return 'ok';
}

export type SitterInput = {
	name: string;
	species: PetSpecies;
	routine: RoutineSlot[];
	notes: string | null;
	vetName: string | null;
	vetPhone: string | null;
	chip: string | null;
	care: { title: string; next: string | null }[];
	contacts: { name: string; phone: string }[];
};

const de = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;

/** Zettel für den Tiersitter */
export function sitterSheet(p: SitterInput): string {
	const lines = [`${PET_SPECIES[p.species].icon} ${p.name} (${PET_SPECIES[p.species].label})`, ''];
	lines.push('Tagesablauf:');
	if (!p.routine.length) lines.push('– bitte ergänzen');
	for (const s of p.routine) lines.push(`– ${s.time} ${s.task}`);
	lines.push('', `Hinweise: ${p.notes?.trim() || 'keine'}`);
	if (p.chip) lines.push(`Chip: ${p.chip}`);
	lines.push(
		'',
		`Tierarzt: ${p.vetName ? `${p.vetName}${p.vetPhone ? `, ${p.vetPhone}` : ''}` : 'bitte ergänzen'}`
	);
	const soon = p.care.filter((c) => c.next);
	if (soon.length) {
		lines.push('', 'Steht an:');
		for (const c of soon) lines.push(`– ${c.title}: ${de(c.next!)}`);
	}
	lines.push('', 'Wir sind erreichbar:');
	if (!p.contacts.length) lines.push('– bitte ergänzen');
	for (const c of p.contacts) lines.push(`– ${c.name}: ${c.phone}`);
	return lines.join('\n');
}

const TASK_STEMS: Record<string, RegExp> = {
	Füttern: /fütter|futter|fress|füttern/i,
	Gassi: /gassi|raus|spazier/i,
	Katzenklo: /klo|streu/i,
	Wasser: /wasser/i
};

/**
 * Sprache: „Bello ist gefüttert“ – welcher offene Eintrag ist gemeint? Der passende, dessen
 * Uhrzeit am nächsten an jetzt liegt (bevorzugt einer aus den letzten 4 Stunden oder der nächsten).
 */
export function matchSlot(
	slots: RoutineSlot[],
	done: string[],
	task: string | null,
	now: string
): RoutineSlot | null {
	const stem = task ? TASK_STEMS[task] : null;
	const open = slots.filter((s) => !done.includes(slotKey(s)) && (!stem || stem.test(s.task)));
	if (!open.length) return null;
	const n = minutes(now);
	return [...open].sort((a, b) => {
		const da = minutes(a.time) - n;
		const db = minutes(b.time) - n;
		// von 4 Stunden vorher bis 1 Stunde danach zuerst, dann nach Abstand
		const pa = da >= -240 && da <= 60 ? 0 : 1;
		const pb = db >= -240 && db <= 60 ? 0 : 1;
		return pa - pb || Math.abs(da) - Math.abs(db);
	})[0];
}
