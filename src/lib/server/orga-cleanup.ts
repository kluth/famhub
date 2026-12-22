/** Stündliches Aufräumen der Orga-Daten: was vorbei ist, braucht niemand mehr. */
import { and, isNotNull, lt } from 'drizzle-orm';
import { db } from './db/index.js';
import { deadlines, escortChanges, letterScans, packItems } from './db/schema.js';
import { addDays } from '#lib/chores/schedule.js';

const DAY = 24 * 60 * 60 * 1000;

export async function cleanupOrga(now = new Date()) {
	const today = now.toISOString().slice(0, 10);
	await db.delete(packItems).where(lt(packItems.day, addDays(today, -7)));
	await db.delete(escortChanges).where(lt(escortChanges.day, addDays(today, -30)));
	// Gelesene Briefe nur 30 Tage (die Vorschläge stehen danach im Kalender)
	await db.delete(letterScans).where(lt(letterScans.createdAt, new Date(now.getTime() - 30 * DAY)));
	// Erledigte einmalige Fristen nach 90 Tagen
	await db
		.delete(deadlines)
		.where(
			and(isNotNull(deadlines.doneAt), lt(deadlines.doneAt, new Date(now.getTime() - 90 * DAY)))
		);
}
