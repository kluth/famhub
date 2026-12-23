import type { PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { todayFor } from '#lib/server/today.js';
import { lessonsBetween, listUntisLinks } from '#lib/server/untis.js';
import { addDays } from '#lib/chores/schedule.js';
import { liveKey } from '#lib/live-topics.js';
import { schoolWeekStart } from '#lib/school.js';

export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('travel'));
	const today = todayFor(family);
	const monday = schoolWeekStart(today);
	const days = [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
	const [links, lessons] = await Promise.all([
		listUntisLinks(family.id),
		lessonsBetween(family.id, days[0], days[4])
	]);
	return {
		today,
		days,
		links: links.map((l) => ({
			memberId: l.memberId,
			isClass: l.elementType === 1,
			name: l.elementName
		})),
		lessons
	};
};
