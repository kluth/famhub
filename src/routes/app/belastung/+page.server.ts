import type { PageServerLoad } from './$types';
import { requireParent } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { parentLoads, LOAD_DAYS } from '#lib/server/load.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireParent(event);
	event.depends(liveKey('calendar'), liveKey('orga'));
	const today = todayFor(family);
	const { rows, summary } = await parentLoads(family, await listFamilyMembers(family.id), today);
	return { today, days: LOAD_DAYS, rows, summary };
};
