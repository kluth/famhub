import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { careOverview } from '#lib/server/care.js';
import { diaryText } from '#lib/care.js';

/** Pflegetagebuch als Text – für den Begutachtungstermin */
export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	const o = await careOverview(family);
	const r = o.relatives.find((x) => x.id === event.params.id);
	if (!r) error(404, 'Nicht gefunden');
	return { name: r.name, text: diaryText(r.name, r.diaryAll) };
};
