import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getKioskMember, requireDevice } from '#lib/server/auth.js';
import { choreBoard } from '#lib/server/chores.js';
import { todayFor } from '#lib/server/today.js';
import { listJoin } from '#lib/voice/say.js';
import { readable } from '#lib/motivation/kids.js';

/**
 * „Was kommt jetzt?“ für Kinder, die noch nicht lesen (P12): die offenen Aufgaben von heute,
 * zum Vorlesen am Tablet.
 */
export const GET: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	const member = await getKioskMember(device);
	if (!member) return json({ say: 'Tippe zuerst unten auf dein Bild.' });
	const board = await choreBoard(family.id, todayFor(family));
	const open = board.filter((c) =>
		c.slots.some((s) => (s.memberId === member.id || s.memberId === null) && !s.done)
	);
	const say = open.length
		? `${member.displayName}, als Nächstes: ${readable(open[0].title)}.${
				open.length > 1
					? ` Danach noch: ${listJoin(open.slice(1, 4).map((c) => readable(c.title)))}.`
					: ''
			}`
		: `${member.displayName}, für heute ist alles geschafft. Super!`;
	return json({ say });
};
