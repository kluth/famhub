import type { Family } from './db/schema.js';
import { localDate } from '#lib/time.js';

/** Heutiges Datum (YYYY-MM-DD) in der Zeitzone der Familie. */
export function todayFor(family: Pick<Family, 'timezone'>, now = new Date()) {
	return localDate(now, family.timezone);
}
