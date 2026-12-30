import { error, redirect } from '@sveltejs/kit';
import { csrfForbidden } from '#lib/csrf.js';
import { localOriginsFor } from '#lib/server/local-url.js';
import { guestActive, mayOpen } from '#lib/roles.js';
import { startCalendarSync } from '#lib/server/calendar-sync.js';
import { startPush } from '#lib/server/push/index.js';
import { startReminders } from '#lib/server/reminders.js';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { sequence } from '@sveltejs/kit/hooks';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { MIGRATIONS_DIR } from '$app/env/private';
import { getTextDirection } from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { client, db } from '#lib/server/db/index.js';
import { closeAllStreams } from '#lib/server/events.js';
import { startMaintenance } from '#lib/server/maintenance.js';
import {
	DEVICE_COOKIE,
	SESSION_COOKIE,
	resolveActiveFamily,
	secureCookies,
	setSessionCookie,
	validateDeviceToken,
	validateSessionToken
} from '#lib/server/auth.js';
import { initSetupToken } from '#lib/server/setup.js';
import { afterMigrations, backupBeforeMigrations } from '#lib/server/update.js';

export const init: ServerInit = async () => {
	// Vor dem Umbau der Datenbank sichern (nur wenn wirklich umgebaut wird)
	const update = await backupBeforeMigrations();
	await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
	await afterMigrations(update).catch((e: unknown) => console.error('Update-Status', e));
	await initSetupToken();
	startMaintenance();
	startCalendarSync();
	startPush();
	startReminders();

	// Offene Live-Streams sofort schließen, sonst wartet der Server bis SHUTDOWN_TIMEOUT
	process.once('SIGTERM', closeAllStreams);
	process.once('SIGINT', closeAllStreams);
	// Nach dem Schließen des HTTP-Servers die DB-Verbindungen beenden, damit der Prozess endet
	process.once('sveltekit:shutdown', () => void client.end({ timeout: 5 }));
};

const handleParaglide: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ request, locale }) => {
		return resolve(
			{ ...event, request },
			{
				transformPageChunk: ({ html }) =>
					html
						.replace('%paraglide.lang%', locale)
						.replace('%paraglide.dir%', getTextDirection(locale))
			}
		);
	});

const handleAuth: Handle = async ({ event, resolve }) => {
	event.locals.user = null;
	event.locals.session = null;
	event.locals.family = null;
	event.locals.member = null;
	event.locals.device = null;
	event.locals.deviceFamily = null;

	const sessionToken = event.cookies.get(SESSION_COOKIE);
	if (sessionToken) {
		const result = await validateSessionToken(sessionToken);
		if (result) {
			event.locals.user = result.user;
			event.locals.session = result.session;
			setSessionCookie(
				event.cookies,
				sessionToken,
				result.session.expiresAt,
				secureCookies(event.url)
			);
			const active = await resolveActiveFamily(result.session, result.user);
			if (active && guestActive(active.member, new Date())) {
				event.locals.family = active.family;
				event.locals.member = active.member;
				// Gäste: nur die freigegebenen Bereiche der App
				const path = event.url.pathname;
				// Kinder mit eigenem Handy (P18) ebenso
				if (path.startsWith('/app') && !mayOpen(active.member.role, path)) {
					if (event.request.method !== 'GET') {
						error(
							403,
							active.member.role === 'guest'
								? 'Für Gäste nicht freigeschaltet.'
								: 'Das machen die Eltern.'
						);
					}
					redirect(303, '/app');
				}
			}
		} else {
			event.cookies.delete(SESSION_COOKIE, { path: '/', secure: secureCookies(event.url) });
		}
	}

	const deviceToken = event.cookies.get(DEVICE_COOKIE);
	if (deviceToken) {
		const result = await validateDeviceToken(deviceToken);
		if (result) {
			event.locals.device = result.device;
			event.locals.deviceFamily = result.family;
		} else {
			event.cookies.delete(DEVICE_COOKIE, { path: '/', secure: secureCookies(event.url) });
		}
	}

	const response = await resolve(event);
	// Keine Seite darf in fremde Frames eingebettet werden (Clickjacking-Schutz)
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Referrer-Policy', 'same-origin');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	// Das Offline-Sprachmodell (Emscripten im Blob-Worker, erbt die CSP der Seite) wertet
	// intern Code aus. Nur die Tablet-Seiten brauchen das; die Eltern-App bleibt streng.
	const csp = response.headers.get('content-security-policy');
	if (csp && event.url.pathname.startsWith('/kiosk')) {
		response.headers.set(
			'content-security-policy',
			csp.replace("script-src 'self'", "script-src 'self' 'unsafe-eval'")
		);
	}
	// Mikrofon und Kamera nur für die eigene Seite (Sprachsteuerung, Anmeldung per Gesicht),
	// Standort nur für „Entfernung von mir“ bei Terminen (bleibt im Browser)
	response.headers.set(
		'Permissions-Policy',
		'microphone=(self), camera=(self), geolocation=(self), payment=(), usb=()'
	);
	return response;
};

/**
 * CSRF-Schutz für Formulare (statt SvelteKits eigener Prüfung): eigener Ursprung oder die
 * lokale Ausweichadresse der Familie, unter der die Anfrage gerade ankommt (P14).
 */
const handleCsrf: Handle = async ({ event, resolve }) => {
	const { request, url } = event;
	const origin = request.headers.get('origin');
	const check = {
		method: request.method,
		contentType: request.headers.get('content-type'),
		origin,
		selfOrigin: url.origin
	};
	if (csrfForbidden({ ...check, extra: [] })) {
		const extra = await localOriginsFor(request.headers.get('host'));
		if (csrfForbidden({ ...check, extra })) {
			const message = `Cross-site ${request.method} form submissions are forbidden`;
			return request.headers.get('accept') === 'application/json'
				? Response.json({ message }, { status: 403 })
				: new Response(message, { status: 403 });
		}
	}
	return resolve(event);
};

export const handle: Handle = sequence(handleCsrf, handleParaglide, handleAuth);
