/** Regeln zum Ausblenden von Terminen (Logik: #lib/calendar/filters.ts). */
import { and, asc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { calendarFilters } from './db/schema.js';
import { publish } from './events.js';
import { FormError } from './validation.js';
import {
	FILTERS_MAX,
	PATTERN_MAX,
	PATTERN_MIN,
	isFilterScope,
	normalize,
	parsePattern,
	type CalendarFilter
} from '#lib/calendar/filters.js';

const UUID = /^[0-9a-f-]{36}$/i;

/** Alle Regeln der Familie – für die Anzeige der Termine */
export async function listFilters(familyId: string): Promise<CalendarFilter[]> {
	return db
		.select({
			memberId: calendarFilters.memberId,
			pattern: calendarFilters.pattern,
			scope: calendarFilters.scope
		})
		.from(calendarFilters)
		.where(eq(calendarFilters.familyId, familyId));
}

/** Eigene Regeln – fremde „nur für mich“-Regeln verraten nichts über andere */
export async function listOwnFilters(familyId: string, memberId: string) {
	return db
		.select({
			id: calendarFilters.id,
			pattern: calendarFilters.pattern,
			scope: calendarFilters.scope
		})
		.from(calendarFilters)
		.where(and(eq(calendarFilters.familyId, familyId), eq(calendarFilters.memberId, memberId)))
		.orderBy(asc(calendarFilters.createdAt));
}

export async function createFilter(
	familyId: string,
	memberId: string,
	input: { pattern: string; scope: string }
) {
	const pattern = parsePattern(input.pattern);
	if (!pattern) {
		throw new FormError(
			`Der Suchtext braucht ${PATTERN_MIN} bis ${PATTERN_MAX} Zeichen.`,
			'pattern'
		);
	}
	if (!isFilterScope(input.scope))
		throw new FormError('Bitte auswählen, wo der Termin fehlen soll.', 'scope');
	const own = await listOwnFilters(familyId, memberId);
	if (own.some((f) => f.scope === input.scope && normalize(f.pattern) === normalize(pattern))) {
		throw new FormError('Diese Regel gibt es schon.', 'pattern');
	}
	if (own.length >= FILTERS_MAX) throw new FormError(`Höchstens ${FILTERS_MAX} Regeln pro Person.`);
	await db.insert(calendarFilters).values({ familyId, memberId, pattern, scope: input.scope });
	publish(familyId, 'calendar');
}

export async function deleteFilter(familyId: string, memberId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Regel nicht gefunden.');
	const deleted = await db
		.delete(calendarFilters)
		.where(
			and(
				eq(calendarFilters.id, id),
				eq(calendarFilters.familyId, familyId),
				eq(calendarFilters.memberId, memberId)
			)
		)
		.returning({ id: calendarFilters.id });
	if (deleted.length === 0) throw new FormError('Regel nicht gefunden.');
	publish(familyId, 'calendar');
}
