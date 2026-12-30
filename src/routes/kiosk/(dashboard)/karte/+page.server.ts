import type { PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { homeOf, mapConfig, searching, upcomingStops } from '#lib/server/maps.js';
import { kioskViewer } from '#lib/server/secrets.js';
import { liveKey } from '#lib/live-topics.js';

/** Tablet: Wohin geht es in den nächsten sieben Tagen? */
export const load: PageServerLoad = async (event) => {
	const { device, family } = requireDevice(event);
	event.depends(liveKey('calendar'), liveKey('presence'));
	const [stops, config] = await Promise.all([
		upcomingStops(family, kioskViewer(device, family), 7),
		mapConfig()
	]);
	return {
		enabled: family.mapsEnabled,
		stops: stops.slice(0, 30),
		home: homeOf(family),
		attribution: config.attribution,
		searching: searching(family.id)
	};
};
