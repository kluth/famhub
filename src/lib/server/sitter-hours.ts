/** Babysitter-Stundenkonto (FM-16, JA-09): Schichten, Monatssummen, bezahlt */
import { and, asc, desc, eq, gt, gte, isNull, lt, lte, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { sitterShifts, type Family } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw } from './validation.js';
import { parseAmount } from '#lib/money.js';
import { MAX_SHIFT_MINUTES } from '#lib/sitter-hours.js';
import { addMonths } from '#lib/deadlines.js';
import { zonedToUtc } from '#lib/time.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const MONTH = /^\d{4}-\d{2}$/;

function cleanName(v: string) {
	return v.trim().replace(/\s+/g, ' ').slice(0, 40);
}

/** Stundenlohn in Cent (leer: wie beim letzten Mal bei dieser Person) */
async function rateFor(familyId: string, name: string, input: string) {
	if (input.trim()) {
		const c = parseAmount(input);
		if (c === null || c > 20_000)
			throw new FormError('Bitte einen Stundenlohn wie 12,50 angeben.', 'rate');
		return c;
	}
	const [last] = await db
		.select({ rate: sitterShifts.rateCents })
		.from(sitterShifts)
		.where(and(eq(sitterShifts.familyId, familyId), eq(sitterShifts.name, name)))
		.orderBy(desc(sitterShifts.startAt))
		.limit(1);
	return last?.rate ?? 0;
}

/** Babysitter-Modus gestartet: Schicht bis zum geplanten Ende */
export async function startShift(
	familyId: string,
	nameInput: string,
	rateInput: string,
	end: Date,
	now = new Date()
) {
	const name = cleanName(nameInput) || 'Babysitter';
	const rateCents = await rateFor(familyId, name, rateInput);
	// Eine noch laufende Schicht endet jetzt
	await db
		.update(sitterShifts)
		.set({ endAt: now })
		.where(
			and(
				eq(sitterShifts.familyId, familyId),
				gt(sitterShifts.endAt, now),
				lt(sitterShifts.startAt, now)
			)
		);
	await db
		.insert(sitterShifts)
		.values({ familyId, name, startAt: now, endAt: end, rateCents, source: 'mode' });
	publish(familyId, 'health');
}

/** Babysitter-Modus beendet: laufende Schicht auf jetzt kürzen */
export async function endShift(familyId: string, now = new Date()) {
	await db
		.update(sitterShifts)
		.set({ endAt: now })
		.where(
			and(
				eq(sitterShifts.familyId, familyId),
				eq(sitterShifts.source, 'mode'),
				gt(sitterShifts.endAt, now),
				lt(sitterShifts.startAt, now)
			)
		);
	publish(familyId, 'health');
}

export async function addManualShift(family: Pick<Family, 'id' | 'timezone'>, form: FormData) {
	const name = cleanName(raw(form, 'name'));
	if (!name) throw new FormError('Wer hat aufgepasst?', 'name');
	const day = raw(form, 'day');
	const from = raw(form, 'from');
	const to = raw(form, 'to');
	if (!DATE.test(day)) throw new FormError('Bitte einen Tag angeben.', 'day');
	if (!HM.test(from) || !HM.test(to))
		throw new FormError('Bitte Uhrzeiten wie 18:00 angeben.', 'from');
	const startAt = zonedToUtc(day, from, family.timezone);
	let endAt = zonedToUtc(day, to, family.timezone);
	// Über Mitternacht
	if (endAt <= startAt) endAt = new Date(endAt.getTime() + 24 * 3_600_000);
	if (endAt.getTime() - startAt.getTime() > MAX_SHIFT_MINUTES * 60_000) {
		throw new FormError('Eine Schicht dauert höchstens 24 Stunden.', 'to');
	}
	const rateCents = await rateFor(family.id, name, raw(form, 'rate'));
	const note = raw(form, 'note').trim().slice(0, 120) || null;
	await db
		.insert(sitterShifts)
		.values({ familyId: family.id, name, startAt, endAt, rateCents, note, source: 'manual' });
	publish(family.id, 'health');
}

/** Schichten eines Monats (YYYY-MM, Ortszeit) */
export async function shiftsIn(family: Pick<Family, 'id' | 'timezone'>, month: string) {
	if (!MONTH.test(month)) return [];
	const from = zonedToUtc(`${month}-01`, '00:00', family.timezone);
	const to = zonedToUtc(addMonths(`${month}-01`, 1), '00:00', family.timezone);
	return db
		.select()
		.from(sitterShifts)
		.where(
			and(
				eq(sitterShifts.familyId, family.id),
				gte(sitterShifts.startAt, from),
				lt(sitterShifts.startAt, to)
			)
		)
		.orderBy(asc(sitterShifts.startAt));
}

/** Bezahlte Betreuungskosten eines Jahres in Cent – für die Steuer-Mappe */
export async function paidInYear(family: Pick<Family, 'id' | 'timezone'>, year: number) {
	const from = zonedToUtc(`${year}-01-01`, '00:00', family.timezone);
	const to = zonedToUtc(`${year + 1}-01-01`, '00:00', family.timezone);
	const [r] = await db
		.select({
			c: sql<number>`coalesce(sum(round(${sitterShifts.rateCents} * least(extract(epoch from (least(${sitterShifts.endAt}, now()) - ${sitterShifts.startAt})) / 60, ${MAX_SHIFT_MINUTES}) / 60)), 0)::int`
		})
		.from(sitterShifts)
		.where(
			and(
				eq(sitterShifts.familyId, family.id),
				gte(sitterShifts.startAt, from),
				lt(sitterShifts.startAt, to),
				sql`${sitterShifts.paidAt} is not null`
			)
		);
	return r?.c ?? 0;
}

/** Alle offenen Schichten einer Person im Monat als bezahlt markieren */
export async function markPaid(
	family: Pick<Family, 'id' | 'timezone'>,
	month: string,
	name: string
) {
	if (!MONTH.test(month)) throw new FormError('Ungültiger Monat.');
	const from = zonedToUtc(`${month}-01`, '00:00', family.timezone);
	const to = zonedToUtc(addMonths(`${month}-01`, 1), '00:00', family.timezone);
	await db
		.update(sitterShifts)
		.set({ paidAt: new Date() })
		.where(
			and(
				eq(sitterShifts.familyId, family.id),
				eq(sitterShifts.name, cleanName(name)),
				gte(sitterShifts.startAt, from),
				lt(sitterShifts.startAt, to),
				lte(sitterShifts.endAt, new Date()),
				isNull(sitterShifts.paidAt)
			)
		);
	publish(family.id, 'health');
}

export async function removeShift(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(sitterShifts)
		.where(and(eq(sitterShifts.id, id), eq(sitterShifts.familyId, familyId)));
	publish(familyId, 'health');
}
