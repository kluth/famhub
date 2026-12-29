import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { requireFamilyMember } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { calendarPhotos } from '#lib/server/photo-calendar.js';
import { todayFor } from '#lib/server/today.js';
import { birthdaysIn, calendarYear, monthGrid } from '#lib/photo-calendar.js';

/** Druckansicht: zwölf Kalenderblätter mit Foto, Wochen ab Montag und Geburtstagen */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	const year = Number(event.url.searchParams.get('jahr') ?? calendarYear(todayFor(family)));
	if (!Number.isInteger(year) || year < 2000 || year > 2100)
		error(404, 'Dieses Jahr gibt es nicht.');
	const [pics, people] = await Promise.all([
		calendarPhotos(family, year, member.id),
		listFamilyMembers(family.id)
	]);
	const list = people
		.filter((p) => p.role !== 'guest')
		.map((p) => ({ name: p.displayName, birthday: p.birthday }));
	return {
		year,
		family: family.name,
		months: Array.from({ length: 12 }, (_, i) => ({
			month: i + 1,
			photo: pics[i + 1] ?? null,
			weeks: monthGrid(year, i + 1),
			birthdays: birthdaysIn(list, i + 1)
		}))
	};
};
