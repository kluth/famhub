/**
 * Besuch und Party am Tablet (P4). „Wir haben Besuch“: keine Namen, Medizin, Geld, Abwesenheiten
 * und Nachrichten. Party: Kamera aus, nur Uhr, Timer, Ablauf und Witze.
 */
import { eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, type Family } from './db/schema.js';
import { publish } from './events.js';
import { localDate, zonedToUtc } from '#lib/time.js';
import { addDays } from '#lib/chores/schedule.js';

export type CompanyKind = 'visitors' | 'party';

/** Ohne Angabe: Besuch 3 Stunden, Party bis 1 Uhr nachts */
const VISITORS_DEFAULT_MS = 3 * 60 * 60_000;
const PARTY_DEFAULT_END = '01:00';
/** Höchstens so lange am Stück */
const MAX_MS = 24 * 60 * 60_000;

/**
 * Bis wann? `time` ist „HH:MM“ (heute, oder morgen, wenn schon vorbei), `hours` eine Dauer.
 * Ohne beides der Standard der Art.
 */
export function companyUntil(
	kind: CompanyKind,
	family: Pick<Family, 'timezone'>,
	opts: { time?: string | null; hours?: number | null } = {},
	now = new Date()
): Date {
	if (opts.hours && opts.hours > 0) {
		return new Date(now.getTime() + Math.min(opts.hours * 60 * 60_000, MAX_MS));
	}
	const time = opts.time ?? (kind === 'party' ? PARTY_DEFAULT_END : null);
	if (!time) return new Date(now.getTime() + VISITORS_DEFAULT_MS);
	const today = localDate(now, family.timezone);
	let at = zonedToUtc(today, time, family.timezone);
	if (at <= now) at = zonedToUtc(addDays(today, 1), time, family.timezone);
	return at;
}

export async function setCompany(
	family: Pick<Family, 'id'>,
	kind: CompanyKind,
	until: Date | null
) {
	await db
		.update(families)
		.set(kind === 'party' ? { partyUntil: until } : { visitorsUntil: until })
		.where(eq(families.id, family.id));
	publish(family.id, 'presence');
	publish(family.id, 'family');
}

export function companyMode(
	family: Pick<Family, 'visitorsUntil' | 'partyUntil'>,
	now = new Date()
): { mode: CompanyKind; until: Date } | null {
	if (family.partyUntil && family.partyUntil > now)
		return { mode: 'party', until: family.partyUntil };
	if (family.visitorsUntil && family.visitorsUntil > now) {
		return { mode: 'visitors', until: family.visitorsUntil };
	}
	return null;
}
