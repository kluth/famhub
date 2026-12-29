/**
 * Schuljahres-Akte je Kind und Termine vor- und nachbereiten (P21b).
 */
import { and, asc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { eventPrep, events, members, schoolFiles, type Family } from './db/schema.js';
import { FormError } from './validation.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { createDeadline } from './deadlines.js';
import { eventsForDays } from './calendar.js';
import { KIOSK_VIEWER } from '#lib/calendar/filters.js';
import { localDate } from '#lib/time.js';
import {
	SCHOOL_TEXT_MAX,
	addNote,
	addQuestion,
	pickEvent,
	questionsSpeech,
	resultMessage,
	schoolFileSpeech,
	schoolYear
} from '#lib/prep.js';
import { isValidDate } from '#lib/special-days.js';

export const SCHOOL_FIELDS = [
	'className',
	'teachers',
	'parentReps',
	'rules',
	'costs',
	'notes'
] as const;
export type SchoolFields = Record<(typeof SCHOOL_FIELDS)[number], string>;

const EMPTY: SchoolFields = {
	className: '',
	teachers: '',
	parentReps: '',
	rules: '',
	costs: '',
	notes: ''
};

async function child(familyId: string, memberId: string) {
	const [m] = await db
		.select({ id: members.id, displayName: members.displayName, role: members.role })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	if (!m || m.role !== 'child') throw new FormError('Die Schulakte gibt es nur für Kinder.');
	return m;
}

/** Kinder der Familie mit ihrer Akte für das Schuljahr */
export async function listSchoolFiles(familyId: string, year: string) {
	const [kids, files] = await Promise.all([
		db
			.select({ id: members.id, displayName: members.displayName })
			.from(members)
			.where(and(eq(members.familyId, familyId), eq(members.role, 'child')))
			.orderBy(asc(members.createdAt)),
		db
			.select()
			.from(schoolFiles)
			.where(and(eq(schoolFiles.familyId, familyId), eq(schoolFiles.year, year)))
	]);
	return kids.map((k) => {
		const f = files.find((x) => x.memberId === k.id);
		return {
			...k,
			file: f
				? (Object.fromEntries(SCHOOL_FIELDS.map((key) => [key, f[key]])) as SchoolFields)
				: null
		};
	});
}

export async function getSchoolFile(familyId: string, memberId: string, year: string) {
	const [f] = await db
		.select()
		.from(schoolFiles)
		.where(
			and(
				eq(schoolFiles.familyId, familyId),
				eq(schoolFiles.memberId, memberId),
				eq(schoolFiles.year, year)
			)
		);
	return f ?? null;
}

export async function saveSchoolFile(
	familyId: string,
	memberId: string,
	year: string,
	input: Partial<SchoolFields>
) {
	await child(familyId, memberId);
	if (!/^\d{4}\/\d{2}$/.test(year)) throw new FormError('Unbekanntes Schuljahr.');
	const values = Object.fromEntries(
		Object.entries(input)
			.filter(([k]) => (SCHOOL_FIELDS as readonly string[]).includes(k))
			.map(([k, v]) => [k, String(v ?? '').slice(0, k === 'className' ? 20 : SCHOOL_TEXT_MAX)])
	) as Partial<SchoolFields>;
	await db
		.insert(schoolFiles)
		.values({ familyId, memberId, year, ...EMPTY, ...values })
		.onConflictDoUpdate({
			target: [schoolFiles.memberId, schoolFiles.year],
			set: { ...values, updatedAt: new Date() }
		});
	publish(familyId, 'orga');
}

/** Notiz nach dem Elternabend: oben in die Akte des laufenden Schuljahrs */
export async function appendSchoolNote(
	family: Pick<Family, 'id' | 'timezone'>,
	memberId: string,
	text: string
) {
	const today = todayFor(family);
	const year = schoolYear(today);
	const file = await getSchoolFile(family.id, memberId, year);
	await saveSchoolFile(family.id, memberId, year, {
		notes: addNote(file?.notes ?? '', text, today)
	});
}

export async function schoolVoiceNote(
	family: Pick<Family, 'id' | 'timezone'>,
	memberId: string | null,
	text: string
): Promise<string> {
	if (!memberId)
		return 'Für welches Kind? Zum Beispiel: Notiz für Linas Schulakte, Klassenfahrt im Mai.';
	const kid = await child(family.id, memberId).catch(() => null);
	if (!kid) return 'Die Schulakte gibt es nur für Kinder.';
	if (text.trim().length < 3) return `Was soll in ${kid.displayName}s Schulakte?`;
	await appendSchoolNote(family, memberId, text);
	return `Notiert in ${kid.displayName}s Schulakte.`;
}

export async function schoolVoiceRead(
	family: Pick<Family, 'id' | 'timezone'>,
	memberId: string | null
): Promise<string> {
	if (!memberId) return 'Für welches Kind? Zum Beispiel: Was steht in Linas Schulakte?';
	const kid = await child(family.id, memberId).catch(() => null);
	if (!kid) return 'Die Schulakte gibt es nur für Kinder.';
	const file = await getSchoolFile(family.id, memberId, schoolYear(todayFor(family)));
	return schoolFileSpeech(kid.displayName, file);
}

// ── Termine vor- und nachbereiten ────────────────────────────────────────────

export async function getPrep(familyId: string, eventId: string) {
	const [p] = await db
		.select()
		.from(eventPrep)
		.where(and(eq(eventPrep.familyId, familyId), eq(eventPrep.eventId, eventId)));
	return p ?? null;
}

async function ownEvent(familyId: string, eventId: string) {
	const [e] = await db
		.select({ id: events.id })
		.from(events)
		.where(and(eq(events.id, eventId), eq(events.familyId, familyId)));
	if (!e) throw new FormError('Termin nicht gefunden.');
}

export async function addPrepQuestion(familyId: string, eventId: string, question: string) {
	await ownEvent(familyId, eventId);
	const prep = await getPrep(familyId, eventId);
	const before = prep?.questions ?? [];
	const questions = addQuestion(before, question);
	if (questions === before) {
		throw new FormError(
			question.trim().length < 3 ? 'Bitte eine Frage eingeben.' : 'Die Frage steht schon drauf.'
		);
	}
	await db
		.insert(eventPrep)
		.values({ eventId, familyId, questions })
		.onConflictDoUpdate({ target: eventPrep.eventId, set: { questions } });
	publish(familyId, 'calendar');
	return questions.length;
}

export async function removePrepQuestion(familyId: string, eventId: string, index: number) {
	const prep = await getPrep(familyId, eventId);
	if (!prep) return;
	const questions = prep.questions.filter((_, i) => i !== index);
	await db
		.update(eventPrep)
		.set({ questions })
		.where(and(eq(eventPrep.familyId, familyId), eq(eventPrep.eventId, eventId)));
	publish(familyId, 'calendar');
}

/**
 * Nach dem Termin: Ergebnis festhalten, Folgefrist anlegen, in die Schulakte schreiben
 * und den anderen Eltern Bescheid geben.
 */
export async function finishPrep(
	family: Pick<Family, 'id' | 'timezone'>,
	member: { id: string; displayName: string },
	event: { id: string; title: string; startAt: Date },
	input: {
		result: string;
		follow: { title: string; due: string } | null;
		schoolFor: string | null;
		open: string[];
	}
) {
	const result = input.result.replace(/\s+\n/g, '\n').trim().slice(0, 1500);
	if (result.length < 2) throw new FormError('Was ist herausgekommen?');
	if (input.follow && !isValidDate(input.follow.due))
		throw new FormError('Bitte ein Datum für die Frist.');
	await ownEvent(family.id, event.id);
	const day = localDate(event.startAt, family.timezone);
	const deadlineId = input.follow
		? await createDeadline(family.id, {
				title: input.follow.title.slice(0, 120),
				icon: '📌',
				due: input.follow.due,
				memberId: input.schoolFor,
				note: `Aus „${event.title}“ am ${day.split('-').reverse().join('.')}`,
				leadDays: [3, 1],
				repeatMonths: null
			})
		: null;
	await db
		.insert(eventPrep)
		.values({
			eventId: event.id,
			familyId: family.id,
			result,
			deadlineId,
			doneAt: new Date(),
			doneBy: member.id
		})
		.onConflictDoUpdate({
			target: eventPrep.eventId,
			set: { result, deadlineId, doneAt: new Date(), doneBy: member.id }
		});
	if (input.schoolFor) {
		await appendSchoolNote(family, input.schoolFor, `${event.title}: ${result}`);
	}
	const [y, m, d] = day.split('-');
	notify(
		{ familyId: family.id, onlyParents: true, exceptMemberId: member.id },
		{
			kind: 'orga',
			title: `${member.displayName}: Ergebnis von „${event.title}“`,
			body: resultMessage({
				title: event.title,
				day: `${Number(d)}.${Number(m)}.${y}`,
				result,
				follow: input.follow
					? { title: input.follow.title, due: input.follow.due.split('-').reverse().join('.') }
					: null,
				open: input.open
			}),
			url: `/app/calendar/${event.id}`,
			tag: `prep-${event.id}`
		}
	);
	publish(family.id, 'calendar');
}

/** Anstehende Termine (60 Tage) für die Sprache – wie am Tablet sichtbar */
async function upcoming(family: Pick<Family, 'id' | 'timezone'>) {
	const today = todayFor(family);
	const list = await eventsForDays(family, today, 60, KIOSK_VIEWER);
	const now = Date.now();
	return list
		.filter((e) => e.endAt.getTime() >= now)
		.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}

function when(family: Pick<Family, 'timezone'>, at: Date) {
	const [, m, d] = localDate(at, family.timezone).split('-');
	return `am ${Number(d)}.${Number(m)}.`;
}

export async function prepVoiceAsk(
	family: Pick<Family, 'id' | 'timezone'>,
	query: string,
	question: string
): Promise<string> {
	const event = pickEvent(await upcoming(family), query);
	if (!event) return `Ich finde keinen anstehenden Termin „${query}“.`;
	try {
		const count = await addPrepQuestion(family.id, event.id, question);
		return `Notiert für „${event.title}“ ${when(family, event.startAt)} – ${count === 1 ? 'die erste Frage' : `jetzt ${count} Fragen`}.`;
	} catch (e) {
		if (e instanceof FormError) return e.message;
		throw e;
	}
}

export async function prepVoiceRead(
	family: Pick<Family, 'id' | 'timezone'>,
	query: string
): Promise<string> {
	const list = await upcoming(family);
	const event = pickEvent(list, query);
	if (!event) return query ? `Ich finde keinen anstehenden Termin „${query}“.` : 'Welcher Termin?';
	const prep = await getPrep(family.id, event.id);
	return questionsSpeech(event.title, prep?.questions ?? []);
}
