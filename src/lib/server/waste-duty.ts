/**
 * Müll-Zuständigkeit (AM-03): je Tonne eine feste Person oder eine „Wer ist dran?“-Reihe.
 * Wer am Abholtag fehlt, wird in der Reihe übersprungen; bei fester Person heißt es „wer springt ein?“.
 */
import { and, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { members, turns, wasteDuties } from './db/schema.js';
import { absentOnDay } from './escort.js';
import { publish } from './events.js';
import { moveTurn } from './turns.js';
import { FormError } from './validation.js';
import { pruneTurn, whoseTurn } from '#lib/motivation/turns.js';
import { WASTE_TYPE_KEYS, type WasteType } from '#lib/waste.js';

export type DutyChoice = { type: WasteType; value: string };
export type Duty = {
	type: WasteType;
	memberId: string | null;
	name: string | null;
	turnId: string | null;
	/** Die feste Person ist an dem Tag nicht da */
	absent: string | null;
};

export async function listDutyChoices(familyId: string): Promise<DutyChoice[]> {
	const rows = await db.select().from(wasteDuties).where(eq(wasteDuties.familyId, familyId));
	return rows.map((r) => ({
		type: r.type,
		value: r.turnId ? `t:${r.turnId}` : r.memberId ? `m:${r.memberId}` : ''
	}));
}

/** value: '' (niemand fest), 'm:<memberId>' oder 't:<turnId>' */
export async function setDuty(familyId: string, type: string, value: string) {
	if (!(WASTE_TYPE_KEYS as readonly string[]).includes(type))
		throw new FormError('Unbekannte Tonne.');
	const t = type as WasteType;
	if (!value) {
		await db
			.delete(wasteDuties)
			.where(and(eq(wasteDuties.familyId, familyId), eq(wasteDuties.type, t)));
		publish(familyId, 'family');
		return;
	}
	const [kind, id] = [value.slice(0, 2), value.slice(2)];
	let memberId: string | null = null;
	let turnId: string | null = null;
	if (kind === 'm:') {
		const [m] = await db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.familyId, familyId), eq(members.id, id)))
			.catch(() => []);
		if (!m) throw new FormError('Diese Person gibt es nicht.');
		memberId = m.id;
	} else if (kind === 't:') {
		const [r] = await db
			.select({ id: turns.id })
			.from(turns)
			.where(and(eq(turns.familyId, familyId), eq(turns.id, id)))
			.catch(() => []);
		if (!r) throw new FormError('Diese Reihe gibt es nicht.');
		turnId = r.id;
	} else throw new FormError('Bitte eine Person oder eine Reihe wählen.');
	await db
		.insert(wasteDuties)
		.values({ familyId, type: t, memberId, turnId })
		.onConflictDoUpdate({
			target: [wasteDuties.familyId, wasteDuties.type],
			set: { memberId, turnId }
		});
	publish(familyId, 'family');
}

/** Wer ist für diese Tonnen am Abholtag dran? */
export async function dutiesFor(
	familyId: string,
	types: readonly WasteType[],
	day: string
): Promise<Duty[]> {
	if (!types.length) return [];
	const [rows, people, rows2, absent] = await Promise.all([
		db.select().from(wasteDuties).where(eq(wasteDuties.familyId, familyId)),
		db
			.select({ id: members.id, name: members.displayName })
			.from(members)
			.where(eq(members.familyId, familyId)),
		db.select().from(turns).where(eq(turns.familyId, familyId)),
		absentOnDay(familyId, day)
	]);
	const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? null;
	const existing = new Set(people.map((p) => p.id));
	const out: Duty[] = [];
	for (const type of types) {
		const row = rows.find((r) => r.type === type);
		if (!row) continue;
		if (row.turnId) {
			const turn = rows2.find((t) => t.id === row.turnId);
			const who = turn ? whoseTurn(pruneTurn(turn, existing, day), day, absent) : null;
			if (who)
				out.push({
					type,
					memberId: who.current,
					name: nameOf(who.current),
					turnId: row.turnId,
					absent: null
				});
		} else if (row.memberId) {
			const away = absent.has(row.memberId);
			out.push({
				type,
				memberId: away ? null : row.memberId,
				name: away ? null : nameOf(row.memberId),
				turnId: null,
				absent: away ? nameOf(row.memberId) : null
			});
		}
	}
	return out;
}

/** Ein Satz für Mitteilung und Sprache: „Leo bringt raus.“ */
export function dutySentence(duties: readonly Duty[]): string | null {
	if (!duties.length) return null;
	const names = [...new Set(duties.map((d) => d.name).filter((n): n is string => !!n))];
	const away = [...new Set(duties.map((d) => d.absent).filter((n): n is string => !!n))];
	const parts: string[] = [];
	if (names.length)
		parts.push(`${names.join(' und ')} ${names.length > 1 ? 'bringen' : 'bringt'} raus.`);
	if (away.length)
		parts.push(
			`${away.join(' und ')} ${away.length > 1 ? 'sind' : 'ist'} nicht da – wer springt ein?`
		);
	return parts.join(' ') || null;
}

/** Nach der Mitteilung ist in der Reihe die/der Nächste dran */
export async function advanceDutyTurns(familyId: string, duties: readonly Duty[], today: string) {
	const done: string[] = [];
	for (const d of duties) {
		if (!d.turnId || !d.memberId || done.includes(d.turnId)) continue;
		done.push(d.turnId);
		await moveTurn({ familyId, id: d.turnId, today, expect: d.memberId }).catch(() => null);
	}
}
