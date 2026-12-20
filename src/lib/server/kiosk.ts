import type { RequestEvent } from '@sveltejs/kit';
import { getKioskMember, requireDevice } from './auth.js';
import { FormError } from './validation.js';

/** Schreibende Aktionen am Tablet brauchen ein per Avatar/PIN angemeldetes Mitglied. */
export async function requireKioskMember(event: RequestEvent) {
	const { device, family } = requireDevice(event);
	const member = await getKioskMember(device);
	if (!member) throw new FormError('Bitte zuerst unten auf dein Bild tippen und anmelden.');
	return { device, family, member };
}
