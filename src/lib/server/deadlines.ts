/** Fristenwächter: Fristen speichern, erledigen (mit Wiederholung) und rechtzeitig erinnern. */
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import { deadlines, families, members, noticeLog, type Member } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { FormError, raw, str } from './validation.js';
import { hourIn } from '#lib/time.js';
import {
	DEADLINE_ICONS,
	MAX_DEADLINES,
	NOTE_MAX,
	REPEAT_OPTIONS,
	TITLE_MAX,
	leadPreset,
	nextDue,
	reminderLead,
	reminderText
} from '#lib/deadlines.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function listDeadlines(familyId: string) {
	return db
		.select()
		.from(deadlines)
		.where(eq(deadlines.familyId, familyId))
		.orderBy(asc(deadlines.due), asc(deadlines.createdAt));
}

export type DeadlineInput = {
	title: string;
	icon: string;
	due: string;
	memberId: string | null;
	note: string | null;
	leadDays: number[];
	repeatMonths: number | null;
};

export function parseDeadlineForm(form: FormData): DeadlineInput {
	const title = str(form, 'title', { label: 'Was', max: TITLE_MAX });
	const icon = raw(form, 'icon');
	if (!DEADLINE_ICONS.includes(icon)) throw new FormError('Bitte ein Bild auswählen.');
	const due = raw(form, 'due');
	if (!DATE.test(due) || Number.isNaN(Date.parse(`${due}T00:00:00Z`))) {
		throw new FormError('Bitte ein gültiges Datum angeben.', 'due');
	}
	const lead = leadPreset(raw(form, 'lead'));
	if (!lead) throw new FormError('Bitte wählen, wann erinnert werden soll.');
	const months = Number(raw(form, 'repeat') || '0');
	if (!REPEAT_OPTIONS.some((o) => o.months === months)) {
		throw new FormError('Bitte eine Wiederholung auswählen.');
	}
	const note = str(form, 'note', { label: 'Notiz', max: NOTE_MAX, optional: true });
	return {
		title,
		icon,
		due,
		memberId: raw(form, 'memberId') || null,
		note: note || null,
		leadDays: [...lead.days],
		repeatMonths: months || null
	};
}

async function checkMember(familyId: string, memberId: string | null) {
	if (!memberId) return;
	if (!UUID.test(memberId)) throw new FormError('Unbekanntes Familienmitglied.');
	const [m] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	if (!m) throw new FormError('Unbekanntes Familienmitglied.');
}

export async function createDeadline(familyId: string, input: DeadlineInput) {
	await checkMember(familyId, input.memberId);
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(deadlines)
		.where(eq(deadlines.familyId, familyId));
	if (count >= MAX_DEADLINES) throw new FormError('Es sind schon sehr viele Fristen eingetragen.');
	const [row] = await db
		.insert(deadlines)
		.values({ familyId, ...input })
		.returning({ id: deadlines.id });
	publish(familyId, 'orga');
	return row.id;
}

export async function updateDeadline(familyId: string, id: string, input: DeadlineInput) {
	if (!UUID.test(id)) throw new FormError('Frist nicht gefunden.');
	await checkMember(familyId, input.memberId);
	const [row] = await db
		.update(deadlines)
		.set(input)
		.where(and(eq(deadlines.id, id), eq(deadlines.familyId, familyId)))
		.returning({ id: deadlines.id });
	if (!row) throw new FormError('Frist nicht gefunden.');
	publish(familyId, 'orga');
}

/** Erledigt: bei Wiederholung die nächste Frist setzen, sonst als erledigt markieren */
export async function completeDeadline(familyId: string, id: string): Promise<string | null> {
	if (!UUID.test(id)) return null;
	const [d] = await db
		.select()
		.from(deadlines)
		.where(and(eq(deadlines.id, id), eq(deadlines.familyId, familyId)));
	if (!d) return null;
	const next = nextDue(d.due, d.repeatMonths);
	await db
		.update(deadlines)
		.set(next ? { due: next, doneAt: null } : { doneAt: new Date() })
		.where(eq(deadlines.id, id));
	publish(familyId, 'orga');
	return next;
}

export async function reopenDeadline(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.update(deadlines)
		.set({ doneAt: null })
		.where(and(eq(deadlines.id, id), eq(deadlines.familyId, familyId)));
	publish(familyId, 'orga');
}

export async function deleteDeadline(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(deadlines).where(and(eq(deadlines.id, id), eq(deadlines.familyId, familyId)));
	publish(familyId, 'orga');
}

/**
 * Abends (ab DAILY_NOTICE_HOUR): Fristen, für die heute der Vorlauf erreicht ist, als Push an
 * die Eltern. Gilt die Frist für ein Mitglied mit eigenem Konto, bekommt es den Hinweis auch.
 * Überfällige Fristen werden nicht weiter angemahnt – sie stehen rot in der App.
 */
export async function sendDeadlineReminders(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const today = todayFor(family, now);
		const open = (await listDeadlines(family.id)).filter((d) => !d.doneAt && d.due >= today);
		if (!open.length) continue;
		const people = await db
			.select({ id: members.id, displayName: members.displayName, role: members.role })
			.from(members)
			.where(eq(members.familyId, family.id));
		for (const d of open) {
			const lead = reminderLead(today, d);
			if (lead === null) continue;
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `deadline:${d.id}:${d.due}:${lead}` })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			sent++;
			const who: Pick<Member, 'displayName' | 'role'> | undefined = people.find(
				(p) => p.id === d.memberId
			);
			const parents = people.filter((p) => p.role === 'parent').map((p) => p.id);
			const memberIds =
				d.memberId && !parents.includes(d.memberId) ? [...parents, d.memberId] : parents;
			notify(
				{ familyId: family.id, memberIds },
				{
					kind: 'orga',
					...reminderText(today, d, who?.displayName ?? null),
					url: '/app/deadlines',
					tag: `deadline-${d.id}`,
					actions: [
						{
							action: 'done',
							title: '✓ Erledigt',
							post: '/app/deadlines?/done',
							fields: { id: d.id }
						}
					]
				}
			);
		}
	}
	return sent;
}
