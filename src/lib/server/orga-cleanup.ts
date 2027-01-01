/** Stündliches Aufräumen der Orga-Daten: was vorbei ist, braucht niemand mehr. */
import { and, isNotNull, lt } from 'drizzle-orm';
import { db } from './db/index.js';
import { deadlines, escortChanges, letterScans, morningNotes, packItems } from './db/schema.js';
import { addDays } from '#lib/chores/schedule.js';
import { schoolYearBegin } from '#lib/prep.js';

const DAY = 24 * 60 * 60 * 1000;

export async function cleanupOrga(now = new Date()) {
	const today = now.toISOString().slice(0, 10);
	await db.delete(packItems).where(lt(packItems.day, addDays(today, -7)));
	// Einmalige Morgen-Erinnerungen, deren Tag vorbei ist
	await db.delete(morningNotes).where(lt(morningNotes.day, addDays(today, -7)));
	await db.delete(escortChanges).where(lt(escortChanges.day, addDays(today, -30)));
	// Gelesene Briefe bis zum Ende des Schuljahres (durchsuchbar), mindestens 30 Tage
	const month = new Date(now.getTime() - 30 * DAY);
	const year = new Date(`${schoolYearBegin(today)}T00:00:00Z`);
	await db.delete(letterScans).where(lt(letterScans.createdAt, year < month ? year : month));
	// Erledigte einmalige Fristen nach 90 Tagen
	await db
		.delete(deadlines)
		.where(
			and(isNotNull(deadlines.doneAt), lt(deadlines.doneAt, new Date(now.getTime() - 90 * DAY)))
		);
}
