import { error, json, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireDevice, setDeviceCookie } from '#lib/server/auth.js';
import { issueTicket, redeemTicket } from '#lib/server/local-url.js';

/**
 * Lokale Ausweichadresse (P14).
 * POST (Tablet, Hauptadresse): Ticket holen – die Adresse, unter der das Tablet im Heimnetz
 * weitermacht, wenn das Internet weg ist.
 * GET ?t=… (Tablet, lokale Adresse): Ticket einlösen, Gerät hier anmelden, weiter zum Dashboard.
 */
export const POST: RequestHandler = async (event) => {
	const { device, family } = requireDevice(event);
	if (!family.localUrl) error(404, 'Keine lokale Adresse eingetragen.');
	const ticket = await issueTicket(device.id);
	return json({
		url: `${family.localUrl}/kiosk/handoff?t=${encodeURIComponent(ticket)}`,
		local: family.localUrl
	});
};

export const GET: RequestHandler = async (event) => {
	const redeemed = await redeemTicket(event.url.searchParams.get('t') ?? '');
	if (!redeemed) error(403, 'Dieses Ticket gilt nicht (mehr). Bitte das Tablet neu koppeln.');
	// Der Schlüssel gilt nur unter der lokalen Adresse; „Secure“ nur, wenn sie https ist
	setDeviceCookie(event.cookies, redeemed.token, redeemed.localUrl.startsWith('https:'));
	redirect(303, '/kiosk');
};
