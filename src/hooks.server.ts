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

export const init: ServerInit = async () => {
	await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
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
			if (active) {
				event.locals.family = active.family;
				event.locals.member = active.member;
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
	return response;
};

export const handle: Handle = sequence(handleParaglide, handleAuth);
