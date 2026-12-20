import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.device) redirect(303, '/kiosk');
	if (locals.user) redirect(303, '/app');
	redirect(303, '/login');
};
