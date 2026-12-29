import { deleteExpense } from './money.js';
import { removePantryItem } from './pantry.js';
import { and, desc, eq, gt, isNull, lt } from 'drizzle-orm';
import { db } from './db/index.js';
import { changeLog, familyRules, members, type Family, type Member } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError } from './validation.js';
import { deleteItem } from './shopping.js';
import { undoCompletion } from './chores.js';
import { removeAbsence } from './escort.js';
import { removeTally } from './rules.js';
import { deleteEvent, restoreEvent } from './calendar.js';
import type { Viewer } from '#lib/calendar/filters.js';
import {
	LOG_DAYS,
	UNDO_MINUTES,
	mayUndo,
	wantsEcho,
	type ChangeChannel,
	type ChangeHow,
	type ChangeUndo
} from '#lib/changes.js';

const UUID = /^[0-9a-f-]{36}$/i;

export type Change = typeof changeLog.$inferSelect;

export type ChangeInput = {
	familyId: string;
	member: Pick<Member, 'id' | 'role' | 'displayName'> | null;
	deviceId?: string | null;
	channel: ChangeChannel;
	how: ChangeHow;
	kind: string;
	summary: string;
	before?: string | null;
	after?: string | null;
	undo: ChangeUndo | null;
};

/**
 * Hält eine Änderung fest. Per Sprache geänderte Dinge melden sich leise bei den Eltern,
 * mit „Rückgängig“ direkt in der Mitteilung.
 */
export async function logChange(input: ChangeInput): Promise<Change> {
	const [row] = await db
		.insert(changeLog)
		.values({
			familyId: input.familyId,
			memberId: input.member?.id ?? null,
			deviceId: input.deviceId ?? null,
			channel: input.channel,
			how: input.how,
			kind: input.kind,
			summary: input.summary,
			before: input.before ?? null,
			after: input.after ?? null,
			undo: input.undo
		})
		.returning();
	publish(input.familyId, 'log');
	if (input.channel === 'voice' && wantsEcho(input.member?.role ?? null, input.how)) {
		const who = input.member?.displayName ?? 'Jemand';
		notify(
			{ familyId: input.familyId, onlyParents: true, exceptMemberId: input.member?.id ?? null },
			{
				kind: 'family',
				title: `Am Tablet: ${who}`,
				body: input.summary,
				url: '/app/protokoll',
				tag: `change-${row.id}`,
				silent: true,
				...(input.undo
					? {
							actions: [
								{
									action: 'undo',
									title: 'Rückgängig',
									post: '/app/protokoll?/undo',
									fields: { id: row.id }
								}
							]
						}
					: {})
			}
		);
	}
	return row;
}

/** Protokoll der letzten 90 Tage, neueste zuerst */
export async function listChanges(
	familyId: string,
	opts: { memberId?: string; since?: Date } = {}
) {
	const since = opts.since ?? new Date(Date.now() - LOG_DAYS * 86_400_000);
	return db
		.select()
		.from(changeLog)
		.where(
			and(
				eq(changeLog.familyId, familyId),
				gt(changeLog.at, since),
				opts.memberId ? eq(changeLog.memberId, opts.memberId) : undefined
			)
		)
		.orderBy(desc(changeLog.at))
		.limit(300);
}

/** Die jüngste Sprach-Änderung dieses Tablets, die „Zurück!“ noch zurücknehmen darf */
export async function lastVoiceChange(familyId: string, deviceId: string, now = new Date()) {
	const [row] = await db
		.select()
		.from(changeLog)
		.where(
			and(
				eq(changeLog.familyId, familyId),
				eq(changeLog.deviceId, deviceId),
				eq(changeLog.channel, 'voice'),
				isNull(changeLog.undoneAt),
				gt(changeLog.at, new Date(now.getTime() - UNDO_MINUTES * 60_000))
			)
		)
		.orderBy(desc(changeLog.at))
		.limit(1);
	return row && row.undo ? row : null;
}

async function memberById(familyId: string, id: string | null) {
	if (!id) return null;
	const [m] = await db
		.select()
		.from(members)
		.where(and(eq(members.id, id), eq(members.familyId, familyId)));
	return m ?? null;
}

/**
 * Nimmt eine Änderung zurück. `by`: wer das in der App/am Tablet tut; `null` heißt „Zurück!“
 * am selben Tablet kurz danach – dann zählt die Person, die geändert hat.
 */
export async function undoChange(
	family: Pick<Family, 'id' | 'timezone'>,
	id: string,
	by: Pick<Member, 'id' | 'role' | 'displayName'> | null
): Promise<Change> {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	const [change] = await db
		.select()
		.from(changeLog)
		.where(and(eq(changeLog.id, id), eq(changeLog.familyId, family.id)));
	if (!change) throw new FormError('Nicht gefunden.');
	if (change.undoneAt) throw new FormError('Das ist schon rückgängig gemacht.');
	if (!change.undo) throw new FormError('Das lässt sich nicht rückgängig machen.');
	if (by && !mayUndo(change, by)) {
		throw new FormError('Zurücknehmen können Eltern oder wer es selbst geändert hat.');
	}
	const actor = by ?? (await memberById(family.id, change.memberId));
	const undo = change.undo;
	switch (undo.type) {
		case 'shopping.remove':
			for (const itemId of undo.itemIds) await deleteItem(family.id, itemId);
			break;
		case 'chore.undo':
			if (!actor) throw new FormError('Wer das abgehakt hat, ist nicht mehr da.');
			// Eltern dürfen immer; „Zurück!“ am Tablet zählt für die Person selbst
			await undoCompletion(family.id, undo.completionId, by ?? actor, undo.day);
			break;
		case 'absence.remove':
			await removeAbsence(family.id, undo.absenceId);
			break;
		case 'rule.drop': {
			const [rule] = await db
				.select()
				.from(familyRules)
				.where(and(eq(familyRules.id, undo.ruleId), eq(familyRules.familyId, family.id)));
			if (rule?.status === 'proposed') {
				await db.delete(familyRules).where(eq(familyRules.id, rule.id));
			} else if (rule) {
				await db.update(familyRules).set({ status: 'retired' }).where(eq(familyRules.id, rule.id));
			}
			publish(family.id, 'rules');
			break;
		}
		case 'tally.remove':
			await removeTally(family.id, undo.tallyId);
			break;
		case 'event.restore':
			await restoreEvent(family, undo.trashId);
			break;
		case 'event.remove':
			await deleteEvent(family.id, undo.eventId, undefined, {
				memberId: by?.id ?? null,
				source: 'voice'
			}).catch(() => undefined);
			break;
		case 'expense.remove':
			await deleteExpense(family.id, undo.expenseId);
			break;
		case 'pantry.remove':
			await removePantryItem(family.id, undo.itemId).catch(() => null);
			break;
	}
	const [done] = await db
		.update(changeLog)
		.set({ undoneAt: new Date(), undoneBy: by?.id ?? change.memberId })
		.where(eq(changeLog.id, change.id))
		.returning();
	publish(family.id, 'log');
	return done;
}

/** Altes Protokoll entfernen */
export async function pruneChanges(now = new Date()) {
	await db
		.delete(changeLog)
		.where(lt(changeLog.at, new Date(now.getTime() - LOG_DAYS * 86_400_000)));
}

/** Termin löschen (Papierkorb) und im Protokoll festhalten – mit „Wiederherstellen“ */
export async function deleteEventLogged(
	family: Pick<Family, 'id' | 'timezone'>,
	id: string,
	viewer: Viewer | undefined,
	member: Pick<Member, 'id' | 'role' | 'displayName'>,
	channel: 'app' | 'tablet',
	deviceId: string | null = null
) {
	const { trash, event } = await deleteEvent(family.id, id, viewer, {
		memberId: member.id,
		source: channel
	});
	const when = new Intl.DateTimeFormat('de-DE', {
		dateStyle: 'medium',
		...(event.allDay ? {} : { timeStyle: 'short' }),
		timeZone: family.timezone
	}).format(event.startAt);
	await logChange({
		familyId: family.id,
		member,
		deviceId,
		channel,
		how: channel === 'app' ? 'konto' : 'angemeldet',
		kind: 'calendar',
		summary: `Termin gelöscht: ${event.title}`,
		before: `${event.title}, ${when}`,
		after: null,
		undo: { type: 'event.restore', trashId: trash.id }
	});
}
