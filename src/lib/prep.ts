/**
 * Schule (P21b): Schuljahres-Akte je Kind (Lehrkräfte, Elternvertreter, Regeln, Kosten,
 * Notizen nach dem Elternabend) und Termine vor- und nachbereiten (Fragen sammeln, vorlesen,
 * danach Ergebnis mit Folgefrist an den Partner). Reine Logik ohne Datenbank.
 */
import { euroText, parseAmount } from '#lib/money.js';
import { fold } from '#lib/voice/text.js';

/** Das Schuljahr beginnt am 1. August: „2026/27“ */
export function schoolYear(today: string): string {
	const y = Number(today.slice(0, 4));
	const start = Number(today.slice(5, 7)) >= 8 ? y : y - 1;
	return `${start}/${String((start + 1) % 100).padStart(2, '0')}`;
}

/** Erster Tag des laufenden Schuljahres (1. August) */
export function schoolYearBegin(today: string): string {
	return `${schoolYear(today).slice(0, 4)}-08-01`;
}

export const SCHOOL_TEXT_MAX = 4000;
export const NOTE_MAX = 600;

export type CostLine = { title: string; cents: number };

/** „Klassenkasse – 12,50 €“ je Zeile → Posten und Summe (Zeilen ohne Betrag zählen nicht) */
export function parseCosts(text: string): { lines: CostLine[]; totalCents: number } {
	const lines: CostLine[] = [];
	for (const raw of text.split(/\r?\n/)) {
		const m =
			/^(.*?\p{L}.*?)[\s:–-]+((?:\d{1,3}(?:\.\d{3})+|\d+)(?:[,.]\d{1,2})?)\s*(?:€|eur|euro)?$/iu.exec(
				raw.trim()
			);
		const cents = m ? parseAmount(m[2]) : null;
		if (m && cents) lines.push({ title: m[1].trim(), cents });
	}
	return { lines, totalCents: lines.reduce((s, l) => s + l.cents, 0) };
}

/** Datierte Notiz oben anhängen („29.12.: …“), die Akte bleibt begrenzt */
export function addNote(notes: string, text: string, day: string): string {
	const t = text.replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX);
	if (!t) return notes;
	const [, m, d] = day.split('-');
	const line = `${Number(d)}.${Number(m)}.: ${t}`;
	return [line, notes.trim()].filter(Boolean).join('\n').slice(0, SCHOOL_TEXT_MAX);
}

/** Was das Tablet auf „Was steht in Linas Schulakte?“ sagt */
export function schoolFileSpeech(
	name: string,
	file: { className: string; teachers: string; costs: string; notes: string } | null
): string {
	if (!file) return `Für ${name} gibt es dieses Schuljahr noch keine Schulakte.`;
	const parts = [`${name}${file.className ? `, Klasse ${file.className}` : ''}.`];
	const teacher = file.teachers.split(/\r?\n/).find((l) => l.trim());
	if (teacher) parts.push(`Lehrkraft: ${teacher.trim()}.`);
	const { totalCents } = parseCosts(file.costs);
	if (totalCents) parts.push(`Kosten bisher ${euroText(totalCents)}.`);
	const note = file.notes.split(/\r?\n/).find((l) => l.trim());
	if (note) parts.push(`Zuletzt notiert: ${note.trim()}`);
	return parts.join(' ');
}

/** Fragen: knapp, ohne Doppelte, höchstens 20 */
export const MAX_QUESTIONS = 20;
export const MAX_QUESTION = 200;

export function addQuestion(list: string[], question: string): string[] {
	const q = question.replace(/\s+/g, ' ').trim().slice(0, MAX_QUESTION);
	if (q.length < 3) return list;
	const withMark = /[?.!]$/.test(q) ? q : `${q}?`;
	const text = withMark[0].toUpperCase() + withMark.slice(1);
	if (list.some((x) => fold(x) === fold(text))) return list;
	return [...list, text].slice(0, MAX_QUESTIONS);
}

/** Zum Vorlesen am Tablet */
export function questionsSpeech(title: string, questions: string[]): string {
	if (!questions.length) return `Für „${title}“ ist noch keine Frage notiert.`;
	const intro =
		questions.length === 1
			? `Eine Frage für „${title}“:`
			: `${questions.length} Fragen für „${title}“:`;
	return [intro, ...questions.map((q, i) => `${i + 1}. ${q}`)].join(' ');
}

/** Info an den Partner nach dem Termin */
export function resultMessage(input: {
	title: string;
	day: string;
	result: string;
	follow: { title: string; due: string } | null;
	open: string[];
}): string {
	const parts = [`${input.title} (${input.day}): ${input.result.trim()}`];
	if (input.follow) parts.push(`Frist ${input.follow.due}: ${input.follow.title}.`);
	if (input.open.length) parts.push(`Noch offen: ${input.open.join(' ')}`);
	return parts.join(' ').slice(0, 900);
}

/** Termine, die nach Vorbereiten klingen (für „Frage für den nächsten Termin“) */
const PREP_WORDS =
	/elternabend|elterngespraech|gespraech|sprechtag|sprechstunde|arzt|aerztin|zahnarzt|beratung|amt|termin|schule|kita|lehrer/;
const NOT_EVENT = new Set(['naechsten', 'naechste', 'naechstes', 'termin', 'morgen', 'heute']);

/**
 * Welcher Termin ist gemeint? Zuerst der nächste, dessen Titel das Wort enthält
 * („Elternabend“, „Kinderarzt“), sonst – bei „nächsten Termin“ – der nächste, der nach
 * Gespräch klingt. `events` sind schon nach Zeit sortiert.
 */
export function pickEvent<T extends { title: string }>(events: T[], query: string): T | null {
	const q = fold(query);
	if (q.length >= 3 && !NOT_EVENT.has(q)) {
		const stem = q.replace(/(en|es|e|s|n)$/, '');
		return (
			events.find((e) => fold(e.title).includes(q)) ??
			events.find((e) => stem.length >= 4 && fold(e.title).includes(stem)) ??
			events.find((e) => {
				const t = fold(e.title);
				return t.length >= 4 && q.includes(t);
			}) ??
			null
		);
	}
	return events.find((e) => PREP_WORDS.test(fold(e.title))) ?? null;
}
