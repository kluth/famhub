import type { PageServerLoad } from './$types';
import { requireFamilyMember } from '#lib/server/auth.js';
import { homeOf, mapConfig, searching, upcomingStops } from '#lib/server/maps.js';
import { memberViewer } from '#lib/calendar/filters.js';
import { liveKey } from '#lib/live-topics.js';

/** Termine mit Ort in den nächsten zwei Wochen auf einer Karte */
export const load: PageServerLoad = async (event) => {
	const { family, member } = requireFamilyMember(event);
	event.depends(liveKey('calendar'));
	const [stops, config] = await Promise.all([
		upcomingStops(family, memberViewer(member.id)),
		mapConfig()
	]);
	return {
		enabled: family.mapsEnabled,
		stops,
		home: homeOf(family),
		parent: member.role === 'parent',
		attribution: config.attribution,
		searching: searching(family.id)
	};
};
