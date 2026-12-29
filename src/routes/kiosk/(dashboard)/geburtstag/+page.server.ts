import type { PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { birthdayScene } from '#lib/server/birthday.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { todayFor } from '#lib/server/today.js';
import { liveKey } from '#lib/live-topics.js';
import { nextOccurrence } from '#lib/special-days.js';
import { dayNumber } from '#lib/chores/schedule.js';
import { sceneSpeech } from '#lib/birthday.js';

/** Geburtstagsseite am Tablet: Ständchen, Fotos aus dem letzten Lebensjahr, Glückwünsche */
export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('together'), liveKey('members'));
	const today = todayFor(family);
	const people = await birthdayScene(family, today);
	let next: { name: string; days: number } | null = null;
	if (!people.length) {
		for (const m of await listFamilyMembers(family.id)) {
			const day = m.birthday ? nextOccurrence({ date: m.birthday, kind: 'birthday' }, today) : null;
			if (!day) continue;
			const days = dayNumber(day) - dayNumber(today);
			if (!next || days < next.days) next = { name: m.displayName, days };
		}
	}
	return {
		people,
		next,
		speech: sceneSpeech(
			people.map((p) => ({ name: p.name, age: p.age, greetings: p.greetings.length }))
		)
	};
};
