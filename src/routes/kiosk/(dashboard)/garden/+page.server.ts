import type { PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { garden } from '#lib/server/garden.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('chores'));
	return { plants: await garden(family.id, todayFor(family)) };
};
