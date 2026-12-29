import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { db } from '#lib/server/db/index.js';
import { devices } from '#lib/server/db/schema.js';
import { levelOf, profiles } from '#lib/server/biometrics.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publish } from '#lib/server/events.js';
import { identify, limitsFor, parseVectors } from '#lib/biometrics.js';
import { RateLimiter } from '#lib/server/rate-limit.js';
import { setCameraOff } from '#lib/server/presence.js';
import { presenceOf, TRACK_PROBES } from '#lib/presence.js';

const limiter = new RateLimiter(600, 60 * 60_000);
/** Höchstens so viele Gesichter je Bild */
const MAX_FACES = 6;

/**
 * Wer ist im Raum? (P4) Drei Aufgaben, je nach Inhalt:
 * - `faces`: Merkmale der Gesichter (je Gesicht die letzten Bilder) → wer ist wer (`null` mit
 *   `unsure` = Familie, aber nicht sicher wer; ohne = fremd). Nichts wird gespeichert.
 * - `state`: die beruhigte Anwesenheit des Tablets (`ids`, `strangers`) – für „Geheim vor …“.
 * - `cameraOff`: Kamera und Mikro für so viele Minuten aus (0 = wieder an).
 */
export const POST: RequestHandler = async (event) => {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.startsWith('application/json')) error(415, 'JSON erwartet');
	const { device, family } = requireDevice(event);
	if (!limiter.consume(device.id)) error(429, 'Zu viele Anfragen.');
	const body = (await event.request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body || typeof body !== 'object') error(400, 'Ungültige Anfrage');
	const now = new Date();

	if ('faces' in body) {
		const faces = Array.isArray(body.faces) ? body.faces.slice(0, MAX_FACES) : [];
		const limits = limitsFor('face', levelOf(family, 'face'));
		// Verkleidungstag, Party oder Gesicht aus: niemand wird erkannt
		const blind =
			!limits ||
			(family.disguiseUntil && family.disguiseUntil > now) ||
			(family.partyUntil && family.partyUntil > now);
		const known = blind ? [] : await profiles(family.id, 'face');
		// Wer die Erkennung pausiert hat (P18), wird nicht genannt – ist aber auch nicht fremd
		const paused = new Set(
			(await listFamilyMembers(family.id)).filter((m) => m.recognitionPaused).map((m) => m.id)
		);
		const result = faces.map((f) => {
			const face = f as { vector?: unknown; vectors?: unknown };
			const vectors = Array.isArray(face?.vectors)
				? parseVectors(face.vectors, 'face', TRACK_PROBES)
				: parseVectors([face?.vector], 'face', 1);
			if (blind || !limits || vectors.length === 0) return { memberId: null, unsure: true };
			const seen = presenceOf(identify(vectors, known, limits), limits.min);
			return seen.memberId && paused.has(seen.memberId) ? { memberId: null, unsure: true } : seen;
		});
		return json({ ids: result.map((r) => r.memberId), unsure: result.map((r) => r.unsure) });
	}

	if ('state' in body) {
		const state = body.state as { ids?: unknown; strangers?: unknown } | null;
		const memberIds = new Set((await listFamilyMembers(family.id)).map((m) => m.id));
		const ids = (Array.isArray(state?.ids) ? state.ids : [])
			.filter((id): id is string => typeof id === 'string' && memberIds.has(id))
			.slice(0, 20)
			.sort();
		const strangers = state?.strangers === true;
		const before = device.presence;
		const changed = !before || before.strangers !== strangers || before.ids.join() !== ids.join();
		await db
			.update(devices)
			.set({ presence: { ids, strangers, at: now.toISOString() } })
			.where(eq(devices.id, device.id));
		if (changed) publish(family.id, 'presence');
		return json({ ok: true });
	}

	if ('cameraOff' in body) {
		const minutes = Number(body.cameraOff);
		if (!Number.isFinite(minutes) || minutes < 0) error(400, 'Ungültige Dauer');
		const until = await setCameraOff(device.id, family.id, minutes);
		return json({ ok: true, until });
	}

	error(400, 'Ungültige Anfrage');
};
