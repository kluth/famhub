import type { PageServerLoad } from './$types';
import { renderSVG } from 'uqr';
import { requireDevice } from '#lib/server/auth.js';
import { openRoom } from '#lib/server/spieleabend.js';

/** Spieleabend: dieses Gerät ist Gastgeber, Handys treten per QR-Code bei */
export const load: PageServerLoad = (event) => {
	const { device, family } = requireDevice(event);
	const room = openRoom(family.id, device.id);
	const url = `${event.url.origin}/spiel/${room.code}`;
	return {
		code: room.code,
		url,
		host: event.url.host,
		qr: renderSVG(url, { border: 2 })
	};
};
