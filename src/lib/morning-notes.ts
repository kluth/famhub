/**
 * Morgen-Erinnerungen: „Nicht vergessen“ groß in der Morgenroutine – für eine Person oder alle,
 * einmalig an einem Tag oder an festen Wochentagen. Reine Logik ohne Datenbank.
 */
import { isoWeekday } from '#lib/chores/schedule.js';

export const NOTE_TEXT_MAX = 120;
export const MAX_NOTES = 60;
export const NOTE_ICONS = [
	'📌',
	'🗑️',
	'📞',
	'💊',
	'🔑',
	'✉️',
	'🛒',
	'🚗',
	'🌱',
	'🎁',
	'💶',
	'🐾',
	'🧺',
	'📝',
	'⚠️'
] as const;

export type NoteRow = {
	id: string;
	memberId: string | null;
	text: string;
	icon: string;
	day: string | null;
	weekdays: number[];
	doneDay: string | null;
};

export type MorningNoteView = {
	id: string;
	/** null: für alle */
	memberId: string | null;
	text: string;
	icon: string;
	done: boolean;
	/** Wiederkehrend (Wochentage) – sonst nur heute */
	repeats: boolean;
};

/** Gilt die Erinnerung an diesem Tag? */
export function noteOn(note: Pick<NoteRow, 'day' | 'weekdays'>, day: string): boolean {
	if (note.day) return note.day === day;
	return note.weekdays.includes(isoWeekday(day));
}

/** Erinnerungen des Tages: offene zuerst, dann für alle vor einzelnen Personen */
export function notesFor(rows: NoteRow[], day: string): MorningNoteView[] {
	return rows
		.filter((n) => noteOn(n, day))
		.map((n) => ({
			id: n.id,
			memberId: n.memberId,
			text: n.text,
			icon: n.icon,
			done: n.doneDay === day,
			repeats: !n.day
		}))
		.sort((a, b) => Number(a.done) - Number(b.done) || Number(!!a.memberId) - Number(!!b.memberId));
}

/** Die nächsten Tage (ab `from`), an denen eine Erinnerung gilt – für die Liste in der App */
export function nextOn(note: Pick<NoteRow, 'day' | 'weekdays'>, from: string): string | null {
	if (note.day) return note.day >= from ? note.day : null;
	if (!note.weekdays.length) return null;
	const start = new Date(`${from}T12:00:00Z`);
	for (let i = 0; i < 7; i++) {
		const d = new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10);
		if (note.weekdays.includes(isoWeekday(d))) return d;
	}
	return null;
}

const LEAD = new Set([
	'mich',
	'uns',
	'dich',
	'euch',
	'alle',
	'daran',
	'dran',
	'dass',
	'an',
	'bitte',
	'frueh',
	'früh',
	'morgens',
	'morgen'
]);

/** Gesprochenen Text aufräumen: „mich daran, den Müll rauszustellen“ → „Den Müll rausstellen“ */
export function cleanNoteText(text: string): string {
	const words = text
		.replace(/[,.!?;:]+/g, ' ')
		.split(/\s+/)
		.filter(Boolean);
	while (words.length > 1 && LEAD.has(words[0].toLowerCase())) words.shift();
	const out = words
		.join(' ')
		// „rauszustellen“ → „rausstellen“, „mitzunehmen“ → „mitnehmen“
		.replace(/\b(raus|mit|an|ab|auf|ein|zurück|weg|los)zu([a-zäöü]{3,})/gi, '$1$2')
		.trim()
		.slice(0, NOTE_TEXT_MAX);
	return out ? out[0].toUpperCase() + out.slice(1) : '';
}

/** Für die Ansage: „Nicht vergessen: Mama: Müll rausstellen. Alle: Fenster zu.“ */
export function notesSpoken(notes: MorningNoteView[], names: Map<string, string>): string | null {
	const open = notes.filter((n) => !n.done);
	if (!open.length) return null;
	const lines = open.map((n) => {
		const who = n.memberId ? names.get(n.memberId) : null;
		return who ? `${who}: ${n.text}` : n.text;
	});
	return `Nicht vergessen: ${lines.join('. ')}.`;
}
