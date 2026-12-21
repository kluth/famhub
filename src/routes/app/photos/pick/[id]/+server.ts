import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { getJob } from '#lib/server/google/photos.js';

/** Stand einer Google-Fotos-Auswahl (die Seite fragt alle paar Sekunden nach) */
export const GET: RequestHandler = (event) => {
	const { family } = requireFamilyMember(event);
	const job = getJob(family.id, event.params.id);
	if (!job) return json({ error: 'Auswahl nicht gefunden.' }, { status: 404 });
	const { status, total, imported, skipped, error, pickerUri } = job;
	return json({ status, total, imported, skipped, error, pickerUri });
};
