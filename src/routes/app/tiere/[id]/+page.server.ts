import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { sitterFor } from '#lib/server/pets.js';

/** Zettel für den Tiersitter */
export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	const sheet = await sitterFor(family, event.params.id);
	if (!sheet) error(404, 'Nicht gefunden');
	return sheet;
};
