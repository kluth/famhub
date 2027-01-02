/** Morgen-Erinnerungen speichern, abhaken und für den Morgen laden. */
import { and, asc, count, eq, gte, isNull, or } from 'drizzle-orm';
import { db } from './db/index.js';
import { members, morningNotes } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import {
	MAX_NOTES,
	NOTE_ICONS,
	NOTE_TEXT_MAX,
	notesFor,
	type MorningNoteView
} from '#lib/morning-notes.js';

const UUID = /^[0-9a-f-]{36}$/i;

export type NoteInput = {
	memberId: string | null;
	text: string;
	icon: string;
	day: string | null;
	weekdays: number[];
};

/** Alle noch gültigen Erinnerungen (einmalige ab heute, wiederkehrende immer) */
export function listNotes(familyId: string, today: string) {
	return db
		.select({
			id: morningNotes.id,
			memberId: morningNotes.memberId,
			text: morningNotes.text,
			icon: morningNotes.icon,
			day: morningNotes.day,
			weekdays: morningNotes.weekdays,
			doneDay: morningNotes.doneDay,
			createdBy: morningNotes.createdBy
		})
		.from(morningNotes)
		.where(
			and(
				eq(morningNotes.familyId, familyId),
				or(isNull(morningNotes.day), gte(morningNotes.day, today))
			)
		)
		.orderBy(asc(morningNotes.day), asc(morningNotes.createdAt));
}

/** Die Erinnerungen eines Tages für Tablet, Ansage und Sprache */
export async function notesOfDay(familyId: string, day: string): Promise<MorningNoteView[]> {
	const rows = await listNotes(familyId, day);
	return notesFor(rows, day);
}

/** Formular in der App */
export function parseNoteForm(form: FormData, today: string): NoteInput {
	const text = str(form, 'text', { label: 'Woran erinnern', max: NOTE_TEXT_MAX });
	const icon = raw(form, 'icon') || NOTE_ICONS[0];
	if (!(NOTE_ICONS as readonly string[]).includes(icon)) {
		throw new FormError('Bitte ein Bild auswählen.');
	}
	const memberId = raw(form, 'memberId') || null;
	if (raw(form, 'mode') === 'weekly') {
		const weekdays = [
			...new Set(
				form
					.getAll('weekday')
					.map((v) => (typeof v === 'string' ? Number(v) : NaN))
					.filter((n) => Number.isInteger(n) && n >= 1 && n <= 7)
			)
		].sort();
		if (!weekdays.length)
			throw new FormError('Bitte mindestens einen Wochentag wählen.', 'weekday');
		return { memberId, text, icon, day: null, weekdays };
	}
	return { memberId, text, icon, day: checkDay(raw(form, 'day'), today), weekdays: [] };
}

export function checkDay(day: string, today: string): string {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || day > addDays(today, 365)) {
		throw new FormError('Bitte einen Tag ab heute wählen.', 'day');
	}
	return day;
}

async function checkMember(familyId: string, memberId: string | null) {
	if (!memberId) return;
	const ok =
		UUID.test(memberId) &&
		(
			await db
				.select({ id: members.id })
				.from(members)
				.where(and(eq(members.familyId, familyId), eq(members.id, memberId)))
		).length > 0;
	if (!ok) throw new FormError('Unbekanntes Familienmitglied.');
}

export async function addNote(familyId: string, input: NoteInput, createdBy: string | null) {
	await checkMember(familyId, input.memberId);
	const [{ n }] = await db
		.select({ n: count() })
		.from(morningNotes)
		.where(eq(morningNotes.familyId, familyId));
	if (n >= MAX_NOTES) throw new FormError(`Höchstens ${MAX_NOTES} Erinnerungen.`);
	const [row] = await db
		.insert(morningNotes)
		.values({ familyId, ...input, createdBy })
		.returning({ id: morningNotes.id });
	publish(familyId, 'morning');
	return row.id;
}

/** Erinnerung ändern (Text, Person, Tag oder Wochentage) – direkt am Eintrag */
export async function updateNote(familyId: string, id: string, input: NoteInput) {
	if (!UUID.test(id)) throw new FormError('Erinnerung nicht gefunden.');
	await checkMember(familyId, input.memberId);
	const changed = await db
		.update(morningNotes)
		.set(input)
		.where(and(eq(morningNotes.familyId, familyId), eq(morningNotes.id, id)))
		.returning({ id: morningNotes.id });
	if (!changed.length) throw new FormError('Erinnerung nicht gefunden.');
	publish(familyId, 'morning');
}

export async function deleteNote(familyId: string, id: string) {
	if (!UUID.test(id)) return false;
	const gone = await db
		.delete(morningNotes)
		.where(and(eq(morningNotes.familyId, familyId), eq(morningNotes.id, id)))
		.returning({ id: morningNotes.id });
	if (gone.length) publish(familyId, 'morning');
	return gone.length > 0;
}

/** Für heute abhaken (oder wieder öffnen); wiederkehrende erscheinen am nächsten Tag neu */
export async function setNoteDone(familyId: string, id: string, day: string, done: boolean) {
	if (!UUID.test(id)) return false;
	const hit = await db
		.update(morningNotes)
		.set({ doneDay: done ? day : null })
		.where(and(eq(morningNotes.familyId, familyId), eq(morningNotes.id, id)))
		.returning({ id: morningNotes.id });
	if (hit.length) publish(familyId, 'morning');
	return hit.length > 0;
}
