import { error, json } from '@sveltejs/kit';
import type { RequestEvent, RequestHandler } from './$types';
import { PUSH_ALLOW_ANY_ENDPOINT } from '$app/env/private';
import { requireUser } from '#lib/server/auth.js';
import { deviceLabel, parseSubscription } from '#lib/server/push/endpoints.js';
import { removeSubscription, saveSubscription } from '#lib/server/push/index.js';

/** Nur JSON: cross-origin nie ohne CORS-Preflight möglich, daher ohne CSRF-Token sicher. */
function requireJson(event: RequestEvent) {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.startsWith('application/json')) error(415, 'JSON erwartet');
}

/** Push-Abo dieses Browsers speichern (oder einem anderen Konto zuordnen). */
export const POST: RequestHandler = async (event) => {
	requireJson(event);
	const { user } = requireUser(event);
	const body: unknown = await event.request.json().catch(() => null);
	const sub = parseSubscription(body, PUSH_ALLOW_ANY_ENDPOINT);
	if (!sub) return json({ ok: false, error: 'Ungültiges Push-Abo.' }, { status: 400 });
	await saveSubscription(user.id, sub, deviceLabel(event.request.headers.get('user-agent')));
	return json({ ok: true });
};

export const DELETE: RequestHandler = async (event) => {
	requireJson(event);
	const { user } = requireUser(event);
	const body = (await event.request.json().catch(() => ({}))) as { endpoint?: unknown };
	if (typeof body.endpoint !== 'string') return json({ ok: false }, { status: 400 });
	await removeSubscription(user.id, { endpoint: body.endpoint });
	return json({ ok: true });
};
