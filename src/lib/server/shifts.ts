/** Schichtdienst (P16): Muster speichern, Tagschlaf am Tablet, Konflikte beim Bringen. */
import { and, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { members, shiftPlans, type Family } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw } from './validation.js';
import { localTime } from '#lib/time.js';
import {
	DEFAULT_SLEEP_HOURS,
	DEFAULT_TIMES,
	SHIFT_CODES,
	parsePattern,
	parseTimes,
	sleepLine,
	sleepingUntil,
	type ShiftPlan,
	type ShiftTimes
} from '#lib/shifts.js';
import { todayFor } from './today.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function asTimes(raw: Record<string, { from: string; to: string }>): ShiftTimes {
	const out = { ...DEFAULT_TIMES };
	for (const code of SHIFT_CODES) if (raw[code]) out[code] = raw[code];
	return out;
}

export async function listShiftPlans(familyId: string): Promise<ShiftPlan[]> {
	const rows = await db.select().from(shiftPlans).where(eq(shiftPlans.familyId, familyId));
	return rows.map((r) => ({
		memberId: r.memberId,
		pattern: r.pattern,
		anchorDay: r.anchorDay,
		times: asTimes(r.times),
		sleepHours: r.sleepHours
	}));
}

/** Muster speichern; leeres Muster löscht den Schichtplan der Person */
export async function saveShiftPlan(familyId: string, form: FormData) {
	const memberId = raw(form, 'memberId');
	if (!UUID.test(memberId)) throw new FormError('Unbekannte Person.');
	const [m] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	if (!m) throw new FormError('Unbekannte Person.');
	const text = raw(form, 'pattern');
	if (!text.trim()) {
		await db.delete(shiftPlans).where(eq(shiftPlans.memberId, memberId));
		publish(familyId, 'family');
		return null;
	}
	const pattern = parsePattern(text);
	if (!pattern) {
		throw new FormError(
			'Bitte das Muster mit F (früh), S (spät), N (nacht), T (tag) und - (frei) schreiben, z. B. FFSSNN--.',
			'pattern'
		);
	}
	const anchorDay = raw(form, 'anchorDay');
	if (!DATE.test(anchorDay))
		throw new FormError('Bitte den ersten Tag des Musters wählen.', 'anchorDay');
	const sleep = Number(raw(form, 'sleepHours') || DEFAULT_SLEEP_HOURS);
	if (!Number.isInteger(sleep) || sleep < 0 || sleep > 12) {
		throw new FormError('Tagschlaf zwischen 0 und 12 Stunden.', 'sleepHours');
	}
	const values = {
		pattern,
		anchorDay,
		times: parseTimes((name) => raw(form, name)),
		sleepHours: sleep,
		updatedAt: new Date()
	};
	await db
		.insert(shiftPlans)
		.values({ memberId, familyId, ...values })
		.onConflictDoUpdate({ target: shiftPlans.memberId, set: values });
	publish(familyId, 'family');
	return pattern;
}

/** Wer schläft gerade nach dem Nachtdienst? → „Papa schläft bis 13:00 – bitte leise“ */
export async function daySleep(
	family: Pick<Family, 'id' | 'timezone'>,
	now = new Date()
): Promise<string | null> {
	const plans = await listShiftPlans(family.id);
	if (!plans.length) return null;
	const day = todayFor(family, now);
	const time = localTime(now, family.timezone);
	const sleepers = plans
		.map((p) => ({ id: p.memberId, until: sleepingUntil(p, day, time) }))
		.filter((s): s is { id: string; until: string } => !!s.until);
	if (!sleepers.length) return null;
	const names = await db
		.select({ id: members.id, name: members.displayName })
		.from(members)
		.where(eq(members.familyId, family.id));
	const until = sleepers.map((s) => s.until).sort()[sleepers.length - 1];
	return sleepLine(
		sleepers.map((s) => names.find((n) => n.id === s.id)?.name ?? '?'),
		until
	);
}
