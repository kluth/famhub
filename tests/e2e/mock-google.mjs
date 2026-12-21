/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return */
// @ts-nocheck – Test-Attrappe mit bewusst losen Typen
// Nachbildung der benötigten Google-APIs (OAuth + Calendar v3) für E2E-Tests.
import { createHash } from 'node:crypto';

export const GOOGLE_EMAIL = 'papa.kalender@gmail.test';

/** @typedef {{ id: string, etag: string, status?: string, summary?: string, description?: string, location?: string, start: any, end: any, recurringEventId?: string }} GEvent */

const state = {
	/** @type {Map<string, string>} code → code_challenge */
	codes: new Map(),
	/** @type {Set<string>} */
	accessTokens: new Set(),
	/** @type {Set<string>} */
	revoked: new Set(),
	counter: 0,
	calendars: [
		{
			id: GOOGLE_EMAIL,
			summary: GOOGLE_EMAIL,
			accessRole: 'owner',
			primary: true,
			backgroundColor: '#4f46e5'
		},
		{
			id: 'familie@group.calendar.google.com',
			summary: 'Familie Kalender',
			accessRole: 'writer',
			backgroundColor: '#16a34a'
		},
		{
			id: 'feiertage@holiday',
			summary: 'Feiertage',
			accessRole: 'reader',
			backgroundColor: '#ca8a04'
		}
	],
	/** @type {Record<string, Map<string, GEvent>>} */
	events: {}
};
for (const c of state.calendars) state.events[c.id] = new Map();

function b64(obj) {
	return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

/** @param {any} t */
function instant(t) {
	return t?.dateTime ? Date.parse(t.dateTime) : Date.parse(`${t?.date}T00:00:00Z`);
}

/** @param {any} body @param {string} [id] */
function newEvent(body, id) {
	state.counter++;
	return {
		id: id ?? `g${state.counter}`,
		etag: `"${state.counter}"`,
		status: 'confirmed',
		summary: body.summary,
		description: body.description,
		location: body.location,
		start: clean(body.start),
		end: clean(body.end),
		recurringEventId: body.recurringEventId
	};
}

/** Google lässt null-Felder weg */
function clean(t) {
	if (!t) return t;
	return Object.fromEntries(Object.entries(t).filter(([, v]) => v !== null && v !== undefined));
}

/** @param {any} payload */
export function seedEvent(calendarId, payload) {
	const e = newEvent(payload, payload.id);
	state.events[calendarId].set(e.id, e);
	return e;
}

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown, headers?: Record<string,string>) => void} send
 * @param {() => Promise<any>} readBody
 * @returns {Promise<boolean>} true, wenn die Anfrage behandelt wurde
 */
export async function handleGoogle(url, req, send, readBody) {
	const path = url.pathname;

	if (path === '/o/oauth2/v2/auth') {
		// Zustimmung wird simuliert: sofort zurück zur App
		const code = `code-${++state.counter}`;
		state.codes.set(code, url.searchParams.get('code_challenge') ?? '');
		const back = new URL(url.searchParams.get('redirect_uri') ?? '');
		back.searchParams.set('code', code);
		back.searchParams.set('state', url.searchParams.get('state') ?? '');
		send(302, undefined, { location: back.toString() });
		return true;
	}

	if (path === '/token' && req.method === 'POST') {
		const form = new URLSearchParams(await readBody());
		if (form.get('client_id') !== 'mock-client' || form.get('client_secret') !== 'mock-secret')
			return (send(401, { error: 'invalid_client', error_description: 'Unauthorized' }), true);
		if (form.get('grant_type') === 'authorization_code') {
			const challenge = state.codes.get(form.get('code') ?? '');
			state.codes.delete(form.get('code') ?? '');
			const verifier = form.get('code_verifier') ?? '';
			if (!challenge || createHash('sha256').update(verifier).digest('base64url') !== challenge) {
				return (send(400, { error: 'invalid_grant' }), true);
			}
			const access = `at-${++state.counter}`;
			state.accessTokens.add(access);
			send(200, {
				access_token: access,
				expires_in: 3600,
				refresh_token: `rt-${state.counter}`,
				id_token: `${b64({ alg: 'none' })}.${b64({ email: GOOGLE_EMAIL })}.sig`
			});
			return true;
		}
		if (form.get('grant_type') === 'refresh_token') {
			if (state.revoked.has(form.get('refresh_token') ?? '')) {
				return (send(400, { error: 'invalid_grant' }), true);
			}
			const access = `at-${++state.counter}`;
			state.accessTokens.add(access);
			send(200, { access_token: access, expires_in: 3600 });
			return true;
		}
		send(400, { error: 'unsupported_grant_type' });
		return true;
	}

	if (path === '/revoke' && req.method === 'POST') {
		const form = new URLSearchParams(await readBody());
		state.revoked.add(form.get('token') ?? '');
		send(200, {});
		return true;
	}

	// --- Steuerung durch die Tests ---
	if (path === '/mock/google/state') {
		send(
			200,
			Object.fromEntries(Object.entries(state.events).map(([k, v]) => [k, [...v.values()]]))
		);
		return true;
	}
	let m = path.match(/^\/mock\/google\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/);
	if (m) {
		const cal = state.events[decodeURIComponent(m[1])];
		if (req.method === 'POST')
			return (send(200, seedEvent(decodeURIComponent(m[1]), await readBody())), true);
		const existing = cal.get(m[2] ?? '');
		if (!existing) return (send(404, {}), true);
		if (req.method === 'PATCH') {
			const patch = await readBody();
			Object.assign(existing, patch, { etag: `"${++state.counter}"` });
			return (send(200, existing), true);
		}
		if (req.method === 'DELETE') return (cal.delete(existing.id), send(204), true);
	}
	if (path === '/mock/google/revoke-all' && req.method === 'POST') {
		for (let i = 0; i <= state.counter; i++) state.revoked.add(`rt-${i}`);
		state.accessTokens.clear();
		send(200, {});
		return true;
	}

	// --- Calendar API ---
	if (!path.startsWith('/calendar/v3/')) return false;
	const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
	if (!state.accessTokens.has(token))
		return (send(401, { error: { message: 'Invalid Credentials' } }), true);

	if (path === '/calendar/v3/users/me/calendarList') {
		send(200, { items: state.calendars });
		return true;
	}
	m = path.match(/^\/calendar\/v3\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/);
	if (!m) return false;
	const calId = decodeURIComponent(m[1]);
	const calendar = state.calendars.find((c) => c.id === calId);
	const events = state.events[calId];
	if (!calendar || !events) return (send(404, { error: { message: 'Not Found' } }), true);
	const writable = calendar.accessRole === 'owner' || calendar.accessRole === 'writer';

	if (!m[2] && req.method === 'GET') {
		const min = Date.parse(url.searchParams.get('timeMin') ?? '1970-01-01T00:00:00Z');
		const max = Date.parse(url.searchParams.get('timeMax') ?? '2100-01-01T00:00:00Z');
		const items = [...events.values()].filter(
			(e) => e.status !== 'cancelled' && instant(e.start) < max && instant(e.end) > min
		);
		send(200, { items });
		return true;
	}
	if (!writable) return (send(403, { error: { message: 'Forbidden' } }), true);
	if (!m[2] && req.method === 'POST') {
		const e = newEvent(await readBody());
		events.set(e.id, e);
		send(200, e);
		return true;
	}
	const existing = events.get(decodeURIComponent(m[2] ?? ''));
	if (!existing) return (send(404, { error: { message: 'Not Found' } }), true);
	if (req.method === 'PATCH') {
		const body = await readBody();
		for (const key of ['summary', 'description', 'location'])
			if (key in body) existing[key] = body[key];
		if (body.start) existing.start = clean(body.start);
		if (body.end) existing.end = clean(body.end);
		existing.etag = `"${++state.counter}"`;
		send(200, existing);
		return true;
	}
	if (req.method === 'DELETE') {
		events.delete(existing.id);
		send(204);
		return true;
	}
	return false;
}
