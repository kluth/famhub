import type { PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';

export const load: PageServerLoad = (event) => {
	requireFamilyMember(event);
};
