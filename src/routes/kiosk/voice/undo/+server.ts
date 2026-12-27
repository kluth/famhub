import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { db } from '#lib/server/db/index.js';
import { changeLog } from '#lib/server/db/schema.js';
import { undoChange } from '#lib/server/changes.js';
import { FormError } from '#lib/server/validation.js';
import { undoableByVoice } from '#lib/changes.js';
import { and, eq } from 'drizzle-orm';

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Knopf „Rückgängig“ auf der Antwort-Karte: nur für eine Sprach-Änderung dieses Tablets aus
 * den letzten Minuten – wie „Zurück!“.
 */
export const POST: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	const body = (await event.request.json().catch(() => ({}))) as { id?: unknown };
	const id = typeof body.id === 'string' && UUID.test(body.id) ? body.id : null;
	if (!id) return json({ say: 'Das finde ich nicht mehr.' }, { status: 404 });
	const [change] = await db
		.select()
		.from(changeLog)
		.where(and(eq(changeLog.id, id), eq(changeLog.familyId, family.id)));
	if (!change || !undoableByVoice(change, device.id, new Date())) {
		return json(
			{ say: 'Das ist schon zu lange her. In der App unter Änderungsprotokoll geht es noch.' },
			{ status: 409 }
		);
	}
	try {
		await undoChange(family, change.id, null);
	} catch (e) {
		if (e instanceof FormError) return json({ say: `Das ging nicht: ${e.message}` });
		throw e;
	}
	return json({ say: `Okay, zurückgenommen: ${change.summary}.` });
};
