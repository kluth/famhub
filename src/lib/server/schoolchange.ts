/**
 * Schulwechsel (P13): Schulen zur Auswahl je Kind. Die Eltern tragen ein, das Kind darf eigene
 * Notizen und einen Daumen dazu geben. Tag der offenen Tür und Anmeldefrist landen auf Wunsch
 * im Kalender bzw. im Fristenwächter.
 */
import { and, asc, count, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { schoolChange, schoolOptions, type Family, type Member } from './db/schema.js';
import { FormError, raw } from './validation.js';
import { publish } from './events.js';
import { createEvent, listCalendars, parseEventForm } from './calendar.js';
import { createDeadline } from './deadlines.js';
import { listFamilyMembers } from './families.js';
import {
	isCheckKey,
	MAX_OPTIONS,
	NOTE_MAX,
	parseOption,
	parseVote,
	type CheckKey
} from '#lib/schoolchange.js';

export type SchoolOptionRow = typeof schoolOptions.$inferSelect;

async function childOf(family: Family, memberId: string) {
	const kid = (await listFamilyMembers(family.id)).find(
		(m) => m.id === memberId && m.role === 'child'
	);
	if (!kid) throw new FormError('Bitte ein Kind auswählen.');
	return kid;
}

function parentOnly(by: Member) {
	if (by.role !== 'parent') throw new FormError('Das dürfen nur die Eltern.');
}

export async function listOptions(familyId: string, memberId?: string) {
	const where = memberId
		? and(eq(schoolOptions.familyId, familyId), eq(schoolOptions.memberId, memberId))
		: eq(schoolOptions.familyId, familyId);
	return db.select().from(schoolOptions).where(where).orderBy(asc(schoolOptions.createdAt));
}

async function getOption(familyId: string, id: string) {
	const [row] = await db
		.select()
		.from(schoolOptions)
		.where(and(eq(schoolOptions.familyId, familyId), eq(schoolOptions.id, id)));
	if (!row) throw new FormError('Diese Schule gibt es nicht mehr.');
	return row;
}

async function defaultCalendar(familyId: string) {
	const calendars = (await listCalendars(familyId)).filter((c) => c.writable && c.syncEnabled);
	return (calendars.find((c) => c.isDefault) ?? calendars[0])?.id ?? null;
}

/** Neue Schule eintragen (nur Eltern); optional Termin und Frist anlegen */
export async function addOption(family: Family, by: Member, form: FormData) {
	parentOnly(by);
	const kid = await childOf(family, raw(form, 'memberId'));
	let input;
	try {
		input = parseOption((k) => raw(form, k));
	} catch (e) {
		throw new FormError(e instanceof Error ? e.message : 'Bitte die Angaben prüfen.');
	}
	const [{ n }] = await db
		.select({ n: count() })
		.from(schoolOptions)
		.where(eq(schoolOptions.memberId, kid.id));
	if (n >= MAX_OPTIONS) throw new FormError(`Höchstens ${MAX_OPTIONS} Schulen je Kind.`);

	let eventId: string | null = null;
	if (input.openDay && raw(form, 'toCalendar') === 'on') {
		const calendarId = await defaultCalendar(family.id);
		if (!calendarId) throw new FormError('Es gibt keinen Kalender zum Eintragen.');
		const fd = new FormData();
		fd.set('title', `Tag der offenen Tür: ${input.name}`);
		fd.set('calendarId', calendarId);
		fd.set('date', input.openDay);
		if (input.openTime) fd.set('startTime', input.openTime);
		else fd.set('allDay', 'on');
		fd.set('memberIds', kid.id);
		fd.set('description', `Schulwechsel ${kid.displayName}`);
		const event = parseEventForm(fd, family.timezone, {
			calendarIds: [calendarId],
			memberIds: [kid.id]
		});
		eventId = (await createEvent(family, event)).id;
	}
	let deadlineId: string | null = null;
	if (input.registerBy && raw(form, 'toDeadline') === 'on') {
		deadlineId = await createDeadline(family.id, {
			title: `Anmeldung ${input.name}`,
			icon: '🏫',
			due: input.registerBy,
			memberId: kid.id,
			note: `Schulwechsel ${kid.displayName}`,
			leadDays: [7, 1],
			repeatMonths: null
		});
	}
	const [row] = await db
		.insert(schoolOptions)
		.values({ familyId: family.id, memberId: kid.id, ...input, eventId, deadlineId })
		.returning();
	publish(family.id, 'learn');
	return row;
}

/** Notiz und Daumen des Kindes (das Kind selbst oder die Eltern) */
export async function saveChildNote(family: Family, by: Member, form: FormData) {
	const row = await getOption(family.id, raw(form, 'id'));
	if (by.role !== 'parent' && by.id !== row.memberId) {
		throw new FormError('Das darf nur das Kind selbst.');
	}
	await db
		.update(schoolOptions)
		.set({
			childNote: raw(form, 'childNote').trim().slice(0, NOTE_MAX),
			childVote: parseVote(raw(form, 'childVote'))
		})
		.where(eq(schoolOptions.id, row.id));
	publish(family.id, 'learn');
}

export async function removeOption(family: Family, by: Member, id: string) {
	parentOnly(by);
	const row = await getOption(family.id, id);
	await db.delete(schoolOptions).where(eq(schoolOptions.id, row.id));
	publish(family.id, 'learn');
}

export async function checksOf(familyId: string): Promise<Record<string, CheckKey[]>> {
	const rows = await db.select().from(schoolChange).where(eq(schoolChange.familyId, familyId));
	return Object.fromEntries(rows.map((r) => [r.memberId, r.done.filter(isCheckKey)]));
}

/** Punkt der Checkliste umschalten (Eltern oder das Kind selbst) */
export async function toggleCheck(family: Family, by: Member, memberId: string, key: string) {
	if (!isCheckKey(key)) throw new FormError('Diesen Punkt gibt es nicht.');
	const kid = await childOf(family, memberId);
	if (by.role !== 'parent' && by.id !== kid.id)
		throw new FormError('Das darf nur das Kind selbst.');
	const [row] = await db.select().from(schoolChange).where(eq(schoolChange.memberId, kid.id));
	const done = row?.done ?? [];
	const next = done.includes(key) ? done.filter((k) => k !== key) : [...done, key];
	await db
		.insert(schoolChange)
		.values({ memberId: kid.id, familyId: family.id, done: next })
		.onConflictDoUpdate({
			target: schoolChange.memberId,
			set: { done: next, updatedAt: new Date() }
		});
	publish(family.id, 'learn');
	return next.includes(key);
}
