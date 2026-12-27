import type { PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { computeYear, listYears } from '#lib/server/memories.js';
import { localDate } from '#lib/time.js';
import { yearSummary } from '#lib/memories.js';

/** Jahresrückblick: das laufende Jahr frisch gerechnet, frühere Jahre wie festgehalten */
export const load: PageServerLoad = async (event) => {
	const { family } = requireFamilyMember(event);
	const year = Number(localDate(new Date(), family.timezone).slice(0, 4));
	const [current, stored] = await Promise.all([computeYear(family, year), listYears(family.id)]);
	const years = [
		{ year, stats: current, live: true },
		...stored.filter((s) => s.year !== year).map((s) => ({ ...s, live: false }))
	];
	return {
		years: years.map((y) => ({ ...y, lines: yearSummary(y.year, y.stats) }))
	};
};
