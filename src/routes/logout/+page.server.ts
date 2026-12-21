import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { SESSION_COOKIE, invalidateSession, secureCookies } from '#lib/server/auth.js';

export const load: PageServerLoad = () => redirect(303, '/app');

export const actions: Actions = {
	default: async ({ locals, cookies, url, setHeaders }) => {
		if (locals.session) await invalidateSession(locals.session.id);
		// Gespeicherte Seiten der abgemeldeten Person verwerfen (der Service Worker
		// räumt seinen Offline-Speicher zusätzlich beim Aufruf der Anmeldung auf)
		setHeaders({ 'clear-site-data': '"cache"' });
		cookies.delete(SESSION_COOKIE, { path: '/', secure: secureCookies(url) });
		redirect(303, '/login');
	}
};
