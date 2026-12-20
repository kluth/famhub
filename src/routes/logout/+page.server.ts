import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { SESSION_COOKIE, invalidateSession, secureCookies } from '#lib/server/auth.js';

export const load: PageServerLoad = () => redirect(303, '/app');

export const actions: Actions = {
	default: async ({ locals, cookies, url }) => {
		if (locals.session) await invalidateSession(locals.session.id);
		cookies.delete(SESSION_COOKIE, { path: '/', secure: secureCookies(url) });
		redirect(303, '/login');
	}
};
