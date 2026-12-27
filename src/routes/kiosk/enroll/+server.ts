import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { cancelEnroll, takeEnroll } from '#lib/server/enroll.js';
import { addSamples, clearSamples } from '#lib/server/biometrics.js';
import { getFamilyMember } from '#lib/server/families.js';
import { MIN_SAMPLES, parseVectors } from '#lib/biometrics.js';
import { publish } from '#lib/server/events.js';

/** Einlernen am Tablet abschließen: Merkmale der Aufnahmen speichern. */
export const POST: RequestHandler = async (event) => {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.startsWith('application/json')) error(415, 'JSON erwartet');
	const { device, family } = requireDevice(event);
	const body = (await event.request.json().catch(() => ({}))) as {
		token?: unknown;
		vectors?: unknown;
	};
	const request = takeEnroll(device.id, typeof body.token === 'string' ? body.token : '');
	if (!request) {
		return json({ ok: false, error: 'Das Einlernen ist abgelaufen.' }, { status: 410 });
	}
	const member = await getFamilyMember(family.id, request.memberId);
	if (!member) return json({ ok: false, error: 'Profil nicht gefunden.' }, { status: 404 });
	const vectors = parseVectors(body.vectors, request.kind);
	if (vectors.length < MIN_SAMPLES) {
		return json({ ok: false, error: 'Zu wenige Aufnahmen.' }, { status: 400 });
	}
	if (request.fresh) await clearSamples(family.id, member.id, request.kind);
	await addSamples(family.id, member.id, request.kind, vectors);
	publish(family.id, 'members');
	publish(family.id, 'enroll');
	return json({ ok: true });
};

/** Abbrechen am Tablet */
export const DELETE: RequestHandler = (event) => {
	const { device, family } = requireDevice(event);
	cancelEnroll(device.id);
	publish(family.id, 'enroll');
	return json({ ok: true });
};
