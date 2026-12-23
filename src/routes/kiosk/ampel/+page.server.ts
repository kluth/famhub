import type { PageServerLoad } from './$types';
import { requireDevice } from '#lib/server/auth.js';
import { listFamilyMembers } from '#lib/server/families.js';
import { publicMember } from '#lib/server/public.js';
import { togetherFlags } from '#lib/server/together.js';
import { liveKey } from '#lib/live-topics.js';

/** Vollbild-Ampel für ein zweites Gerät im Kinderzimmer (?kind=Lina oder ?kind=<id> zeigt nur ein Kind) */
export const load: PageServerLoad = async (event) => {
	const { family } = requireDevice(event);
	event.depends(liveKey('together'), liveKey('members'));
	const kind = event.url.searchParams.get('kind')?.trim().toLowerCase();
	const [people, flags] = await Promise.all([
		listFamilyMembers(family.id),
		togetherFlags(family.id)
	]);
	const only = kind
		? (people.find((m) => m.id === kind || m.displayName.toLowerCase() === kind)?.id ?? 'unbekannt')
		: null;
	return {
		timezone: family.timezone,
		members: people.map(publicMember),
		ampel: flags.ampel.filter((a) => !only || a.memberId === only)
	};
};
