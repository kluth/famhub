import { sql } from 'drizzle-orm';
import { db } from './db';
import { users } from './db/schema';
import { SETUP_TOKEN } from '$app/env/private';
import { generateToken, safeEqual } from './crypto';

/**
 * Einmal-Token für die Ersteinrichtung. Existiert nur im Speicher, solange noch kein Konto
 * angelegt ist, und wird beim Start ins Server-Log geschrieben.
 */
let setupToken: string | null = null;

export async function needsSetup(): Promise<boolean> {
	const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
	return row.count === 0;
}

export async function initSetupToken() {
	if (!(await needsSetup())) {
		setupToken = null;
		return;
	}
	setupToken = SETUP_TOKEN ?? generateToken();
	console.log(
		'\n================ FamHub Ersteinrichtung ================\n' +
			'Noch kein Konto vorhanden. Öffne im Browser:\n' +
			`  <deine-adresse>/setup?token=${setupToken}\n` +
			'========================================================\n'
	);
}

export function checkSetupToken(token: string | null): boolean {
	return !!setupToken && !!token && safeEqual(setupToken, token);
}

export function clearSetupToken() {
	setupToken = null;
}
