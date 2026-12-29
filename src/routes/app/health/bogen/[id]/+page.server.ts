import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { sheetFor } from '#lib/server/health-year.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	const sheet = await sheetFor(family, event.params.id);
	if (!sheet) error(404, 'Nicht gefunden');
	return sheet;
};
