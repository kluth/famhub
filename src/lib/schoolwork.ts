/**
 * Hausaufgaben und Klassenarbeiten (P13b): Countdown, Lernplan in kleinen Schritten,
 * Vorschläge vom Wochenplan-Foto. Reine Logik, ohne Datenbank.
 */
import { addDays, dayNumber, isoWeekday } from '#lib/chores/schedule.js';

export const WORK_KINDS = { homework: 'Hausaufgabe', exam: 'Klassenarbeit' } as const;
export type WorkKind = keyof typeof WORK_KINDS;
export const isWorkKind = (v: string): v is WorkKind => v in WORK_KINDS;

export const SUBJECT_MAX = 30;
export const TITLE_MAX = 120;
/** So weit voraus nimmt FamHub Termine vom Wochenplan an */
export const HORIZON_DAYS = 90;

/** Lernplan: höchstens so viele Lerntage vor der Arbeit */
export const PLAN_DAYS = 5;
/** Von hinten gedacht: der letzte Tag vor der Arbeit ist der wichtigste */
export const PLAN_STEPS = [
	'Stoff durchlesen und Fragen sammeln',
	'Aufgaben üben',
	'Schwieriges nochmal üben',
	'Probetest machen',
	'Kurz wiederholen und früh schlafen'
] as const;

export type PlanStep = { day: string; step: string; done: boolean };

/**
 * Lernplan von heute bis zum Tag vor der Arbeit: höchstens fünf Tage, je ein kleiner Schritt.
 * Bei wenig Zeit fallen die ersten Schritte weg, nie „Probetest“ und „Wiederholen“.
 */
export function examPlan(today: string, dueOn: string): PlanStep[] {
	const days = dayNumber(dueOn) - dayNumber(today);
	const count = Math.min(PLAN_DAYS, Math.max(0, days));
	const steps = PLAN_STEPS.slice(PLAN_STEPS.length - count);
	return steps.map((step, i) => ({ day: addDays(dueOn, i - count), step, done: false }));
}

/** Plan neu ausrichten (Termin verschoben): Erledigtes bleibt erledigt, wenn der Schritt noch vorkommt */
export function replan(old: readonly PlanStep[], today: string, dueOn: string): PlanStep[] {
	const done = new Set(old.filter((s) => s.done).map((s) => s.step));
	return examPlan(today, dueOn).map((s) => ({ ...s, done: done.has(s.step) }));
}

export function todayStep(plan: readonly PlanStep[], today: string): PlanStep | null {
	return plan.find((s) => s.day === today) ?? null;
}

/** Offene Schritte von früher, die noch fehlen (zum Nachholen) */
export function missedSteps(plan: readonly PlanStep[], today: string): PlanStep[] {
	return plan.filter((s) => !s.done && s.day < today);
}

const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export function daysUntil(dueOn: string, today: string): number {
	return dayNumber(dueOn) - dayNumber(today);
}

/** „heute“, „morgen“, „am Freitag“, „in 12 Tagen“, „vor 2 Tagen“ */
export function dueLabel(dueOn: string, today: string): string {
	const d = daysUntil(dueOn, today);
	if (d === 0) return 'heute';
	if (d === 1) return 'morgen';
	if (d === -1) return 'gestern';
	if (d < 0) return `vor ${-d} Tagen`;
	if (d < 7) return `am ${WEEKDAYS[isoWeekday(dueOn) - 1]}`;
	return `in ${d} Tagen`;
}

export type Work = {
	id: string;
	kind: WorkKind;
	subject: string;
	title: string;
	dueOn: string;
	doneAt: Date | string | null;
	plan: PlanStep[];
};

/** Offen und noch nicht vorbei (Arbeiten: bis zum Tag selbst; Hausaufgaben: auch überfällig) */
export function openWork<T extends Work>(list: readonly T[], today: string): T[] {
	return list
		.filter((w) => !w.doneAt && (w.kind === 'homework' || w.dueOn >= today))
		.toSorted((a, b) => a.dueOn.localeCompare(b.dueOn) || a.subject.localeCompare(b.subject));
}

export function workName(w: Pick<Work, 'kind' | 'subject' | 'title'>): string {
	if (w.kind === 'exam')
		return `${w.subject ? `${w.subject}-` : ''}Arbeit${w.title ? ` (${w.title})` : ''}`;
	return [w.subject, w.title].filter(Boolean).join(' – ') || 'Hausaufgabe';
}

const list = (parts: string[]) =>
	parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} und ${parts.at(-1)}`;

/** „Ben hat auf: Mathe – Seite 34 bis morgen und Deutsch – Gedicht am Freitag.“ */
export function homeworkSpeech(name: string, work: readonly Work[], today: string): string {
	const open = openWork(work, today).filter((w) => w.kind === 'homework');
	if (!open.length) return `${name} hat gerade keine Hausaufgaben eingetragen.`;
	const parts = open.slice(0, 5).map((w) => {
		const d = daysUntil(w.dueOn, today);
		return `${workName(w)} ${d < 0 ? '(überfällig)' : `bis ${dueLabel(w.dueOn, today)}`}`;
	});
	const more = open.length > 5 ? ` Und noch ${open.length - 5} mehr.` : '';
	return `${name} hat auf: ${list(parts)}.${more}`;
}

/** „Mathe-Arbeit in 4 Tagen. Heute im Lernplan: Aufgaben üben.“ */
export function examSpeech(name: string, work: readonly Work[], today: string): string {
	const exams = openWork(work, today).filter((w) => w.kind === 'exam');
	if (!exams.length) return `Für ${name} ist keine Klassenarbeit eingetragen.`;
	const [next, ...rest] = exams;
	const d = daysUntil(next.dueOn, today);
	const when =
		d === 0 ? 'ist heute' : d === 1 ? 'ist morgen' : `ist ${dueLabel(next.dueOn, today)}`;
	let say = `${name}s ${workName(next)} ${when}.`;
	const step = todayStep(next.plan, today);
	if (step)
		say += step.done
			? ` Der Lernschritt für heute ist geschafft.`
			: ` Heute im Lernplan: ${step.step}.`;
	const missed = missedSteps(next.plan, today);
	if (missed.length) say += ` Nachholen: ${missed.map((s) => s.step).join(', ')}.`;
	if (rest.length) {
		say += ` Danach: ${rest
			.slice(0, 3)
			.map((w) => `${workName(w)} ${dueLabel(w.dueOn, today)}`)
			.join(', ')}.`;
	}
	return say;
}

/** Fach aus einem gesprochenen Satz (gefaltet: ä→ae usw.) */
export const SUBJECT_WORDS: Record<string, string> = {
	mathe: 'Mathe',
	mathematik: 'Mathe',
	rechnen: 'Mathe',
	deutsch: 'Deutsch',
	englisch: 'Englisch',
	sachunterricht: 'Sachunterricht',
	sachkunde: 'Sachunterricht',
	hsu: 'HSU',
	musik: 'Musik',
	kunst: 'Kunst',
	religion: 'Religion',
	ethik: 'Ethik',
	franzoesisch: 'Französisch',
	latein: 'Latein',
	spanisch: 'Spanisch',
	bio: 'Biologie',
	biologie: 'Biologie',
	physik: 'Physik',
	chemie: 'Chemie',
	erdkunde: 'Erdkunde',
	geografie: 'Erdkunde',
	geschichte: 'Geschichte',
	informatik: 'Informatik',
	sport: 'Sport'
};

export function subjectIn(tokens: readonly string[]): string | null {
	for (const t of tokens) {
		const hit = SUBJECT_WORDS[t.replace(/(hausaufgaben?|arbeit|test|probe)$/, '')];
		if (hit) return hit;
	}
	return null;
}

const fold = (s: string) =>
	s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

/** Gleiches Fach (Mathe = Mathematik)? */
export function sameSubject(a: string, b: string): boolean {
	const norm = (s: string) => SUBJECT_WORDS[fold(s).trim()] ?? s.trim().toLowerCase();
	return norm(a) === norm(b);
}

export type WeekPlanItem = { kind: WorkKind; subject: string; title: string; dueOn: string };

export const WEEKPLAN_SYSTEM = `Du liest am Familien-Tablet einen Wochenplan, ein Hausaufgabenheft oder eine Notiz der Lehrkraft eines Schulkindes von einem Foto ab.
- items: jede Hausaufgabe (kind "homework") und jede angekündigte Klassenarbeit, Probe, Schulaufgabe oder jeden Test (kind "exam").
- subject: das Fach kurz („Mathe“, „Deutsch“, „Englisch“, „Sachunterricht“); leer, wenn keins erkennbar.
- title: was zu tun ist, kurz und so wie auf dem Blatt („AH S. 34 Nr. 2“, „Gedicht lernen“, „Thema Brüche“), höchstens 120 Zeichen.
- dueOn: Datum im Format JJJJ-MM-TT. Rechne Wochentage („bis Freitag“, „Do“) vom angegebenen heutigen Datum aus auf den nächsten passenden Tag. Ohne Angabe bei Hausaufgaben: der nächste Schultag (Montag bis Freitag). Bei Arbeiten ohne Datum weglassen.
- Nichts erfinden. Ist nichts Lesbares zu sehen, gib items leer zurück.`;

export const WEEKPLAN_SCHEMA = {
	type: 'object',
	properties: {
		items: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					kind: { type: 'string', enum: ['homework', 'exam'] },
					subject: { type: 'string' },
					title: { type: 'string' },
					dueOn: { type: 'string' }
				},
				required: ['kind', 'subject', 'title', 'dueOn'],
				additionalProperties: false
			}
		}
	},
	required: ['items'],
	additionalProperties: false
} as const;

export function weekPlanPrompt(today: string): string {
	return `Heute ist ${WEEKDAYS[isoWeekday(today) - 1]}, der ${today}. Was steht auf dem Blatt?`;
}

/** KI-Antwort prüfen: gültige Daten von heute bis 90 Tage voraus, Texte gekürzt, ohne Doppelte */
export function parseWeekPlan(answer: unknown, today: string): WeekPlanItem[] {
	const items = (answer as { items?: unknown } | null)?.items;
	if (!Array.isArray(items)) return [];
	const out: WeekPlanItem[] = [];
	const text = (v: unknown) => (typeof v === 'string' ? v : '');
	for (const raw of items as Record<string, unknown>[]) {
		if (!raw || typeof raw !== 'object') continue;
		const kind = text(raw.kind);
		const dueOn = text(raw.dueOn);
		if (!isWorkKind(kind) || !/^\d{4}-\d{2}-\d{2}$/.test(dueOn)) continue;
		if (Number.isNaN(Date.parse(`${dueOn}T12:00:00Z`))) continue;
		const d = daysUntil(dueOn, today);
		if (d < 0 || d > HORIZON_DAYS) continue;
		const subject = text(raw.subject).trim().slice(0, SUBJECT_MAX);
		const title = text(raw.title).replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);
		if (!subject && !title) continue;
		if (
			out.some(
				(o) => o.kind === kind && o.dueOn === dueOn && o.subject === subject && o.title === title
			)
		)
			continue;
		out.push({ kind, subject, title, dueOn });
		if (out.length >= 20) break;
	}
	return out;
}
