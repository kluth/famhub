import { text } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db/index.js';

/** Health-Check für Docker: prüft auch die Datenbankverbindung. */
export const GET: RequestHandler = async () => {
	try {
		await db.execute(sql`select 1`);
		return text('ok', { headers: { 'cache-control': 'no-store' } });
	} catch {
		return text('db unavailable', { status: 503 });
	}
};
