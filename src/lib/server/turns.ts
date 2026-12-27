/** „Wer ist dran?“ – Reihenfolgen anlegen, weiterreichen, zurücknehmen. */
import { and, asc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { members, turns, type Member, type Turn } from './db/schema.js';
import { absentOnDay } from './escort.js';
import { publish } from './events.js';
import { FormError, raw } from './validation.js';
import {
	MAX_TURNS,
	TURN_ICONS,
	TURN_TITLE_MAX,
	UNDO_MS,
	advance,
	isTurnMode,
	pruneTurn,
	setTurn,
	whoseTurn,
	type TurnMode
} from '#lib/motivation/turns.js';

const UUID = /^[0-9a-f-]{36}$/i;

export type TurnView = {
	id: string;
	title: string;
	icon: string;
	mode: TurnMode;
	memberIds: string[];
	current: string | null;
	next: string | null;
	/** Lässt sich „weiter“ noch zurücknehmen? */
	canUndo: boolean;
	/** Wäre dran, fehlt aber heute (krank, verreist) */
	skipped: string[];
};

function toView(
	turn: Turn,
	existing: Set<string>,
	today: string,
	now: Date,
	absent: ReadonlySet<string>
): TurnView {
	const t = pruneTurn(turn, existing, today);
	const who = whoseTurn(t, today, absent);
	return {
		id: t.id,
		title: t.title,
		icon: t.icon,
		mode: isTurnMode(t.mode) ? t.mode : 'manual',
		memberIds: t.memberIds,
		current: who?.current ?? null,
		next: who && who.next !== who.current ? who.next : null,
		canUndo: t.prevIdx !== null && !!t.changedAt && now.getTime() - t.changedAt.getTime() < UNDO_MS,
		skipped: who?.skipped ?? []
	};
}

async function memberIdsOf(familyId: string) {
	const rows = await db
		.select({ id: members.id })
		.from(members)
		.where(eq(members.familyId, familyId));
	return new Set(rows.map((r) => r.id));
}

export async function listTurns(familyId: string, today: string, now = new Date()) {
	const [rows, existing, absent] = await Promise.all([
		db
			.select()
			.from(turns)
			.where(eq(turns.familyId, familyId))
			.orderBy(asc(turns.position), asc(turns.createdAt)),
		memberIdsOf(familyId),
		absentOnDay(familyId, today)
	]);
	return rows.map((t) => toView(t, existing, today, now, absent));
}

async function getTurn(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [turn] = await db
		.select()
		.from(turns)
		.where(and(eq(turns.id, id), eq(turns.familyId, familyId)));
	return turn ?? null;
}

/** Formular: Titel, Bild, Modus und die Reihenfolge als memberIds (in Reihenfolge) */
export async function parseTurnForm(familyId: string, form: FormData) {
	const title = raw(form, 'title').trim();
	if (!title || title.length > TURN_TITLE_MAX) {
		throw new FormError(`Bitte einen Namen (max. ${TURN_TITLE_MAX} Zeichen) angeben.`, 'title');
	}
	const icon = raw(form, 'icon');
	const mode = raw(form, 'mode');
	const existing = await memberIdsOf(familyId);
	const memberIds = [...new Set(form.getAll('memberIds').map(String))].filter((id) =>
		existing.has(id)
	);
	if (memberIds.length < 2) {
		throw new FormError('Bitte mindestens zwei Personen auswählen.', 'memberIds');
	}
	return {
		title,
		icon: TURN_ICONS.includes(icon) ? icon : TURN_ICONS[0],
		mode: isTurnMode(mode) ? mode : 'manual',
		memberIds
	};
}

export async function createTurn(
	familyId: string,
	input: Awaited<ReturnType<typeof parseTurnForm>>,
	today: string
) {
	const count = (await db.select({ id: turns.id }).from(turns).where(eq(turns.familyId, familyId)))
		.length;
	if (count >= MAX_TURNS) throw new FormError(`Höchstens ${MAX_TURNS} Reihenfolgen.`);
	await db.insert(turns).values({ familyId, ...input, idx: 0, changedOn: today, position: count });
	publish(familyId, 'turns');
}

export async function updateTurn(
	familyId: string,
	id: string,
	input: Awaited<ReturnType<typeof parseTurnForm>>,
	today: string
) {
	const turn = await getTurn(familyId, id);
	if (!turn) throw new FormError('Nicht gefunden.');
	// Wer gerade dran ist, bleibt dran – auch wenn sich die Reihenfolge ändert
	const who = whoseTurn(turn, today);
	const keep = who ? input.memberIds.indexOf(who.current) : -1;
	await db
		.update(turns)
		.set({
			...input,
			idx: keep < 0 ? 0 : keep,
			changedOn: today,
			prevIdx: null,
			prevChangedOn: null,
			changedAt: null
		})
		.where(eq(turns.id, turn.id));
	publish(familyId, 'turns');
}

export async function deleteTurn(familyId: string, id: string) {
	const turn = await getTurn(familyId, id);
	if (!turn) return;
	await db.delete(turns).where(eq(turns.id, turn.id));
	publish(familyId, 'turns');
}

/**
 * Weiterreichen oder jemand Bestimmtes einsetzen. `expect` ist, wer laut Bildschirm gerade
 * dran war – haben zwei gleichzeitig getippt, zählt nur der erste Tipp.
 */
export async function moveTurn(opts: {
	familyId: string;
	id: string;
	actor?: Pick<Member, 'id'> | null;
	today: string;
	to?: string | null;
	expect?: string | null;
	/** Darf die Person weiterreichen? Bekommt, wer gerade dran ist (am Tablet: nur sie selbst oder Eltern) */
	allow?: (current: string) => boolean;
}) {
	const raw0 = await getTurn(opts.familyId, opts.id);
	if (!raw0) throw new FormError('Nicht gefunden.');
	const turn = pruneTurn(raw0, await memberIdsOf(opts.familyId), opts.today);
	const absent = await absentOnDay(opts.familyId, opts.today);
	const who = whoseTurn(turn, opts.today, absent);
	if (!who) throw new FormError('Niemand in der Reihenfolge.');
	if (opts.expect && opts.expect !== who.current) return who;
	if (opts.allow && !opts.allow(who.current)) {
		throw new FormError('Weiterreichen darf nur, wer gerade dran ist – oder Mama/Papa.');
	}
	const next = opts.to ? setTurn(turn, opts.to, opts.today) : advance(turn, opts.today, absent);
	if (!next) throw new FormError('Diese Person ist nicht in der Reihenfolge.');
	await db
		.update(turns)
		.set({
			memberIds: turn.memberIds,
			idx: next.idx,
			changedOn: next.changedOn,
			prevIdx: turn.memberIds.indexOf(who.current),
			prevChangedOn: opts.today,
			changedAt: new Date(),
			changedBy: opts.actor?.id ?? null
		})
		.where(eq(turns.id, turn.id));
	publish(opts.familyId, 'turns');
	return whoseTurn({ ...turn, ...next }, opts.today, absent);
}

/** „Hoppla“: das letzte Weiterreichen zurücknehmen (nur kurz danach) */
export async function undoTurn(
	familyId: string,
	id: string,
	now = new Date(),
	/** Am Tablet: nur, wer weitergereicht hat, oder ein Elternteil */
	by?: Pick<Member, 'id' | 'role'>
) {
	const turn = await getTurn(familyId, id);
	if (!turn || turn.prevIdx === null || turn.prevChangedOn === null || !turn.changedAt) {
		throw new FormError('Da gibt es nichts zurückzunehmen.');
	}
	if (by && by.role !== 'parent' && turn.changedBy !== by.id) {
		throw new FormError('Zurücknehmen darf nur, wer weitergereicht hat – oder Mama/Papa.');
	}
	if (now.getTime() - turn.changedAt.getTime() >= UNDO_MS) {
		throw new FormError('Das ist schon zu lange her.');
	}
	await db
		.update(turns)
		.set({
			idx: turn.prevIdx,
			changedOn: turn.prevChangedOn,
			prevIdx: null,
			prevChangedOn: null,
			changedAt: null
		})
		.where(eq(turns.id, turn.id));
	publish(familyId, 'turns');
}
