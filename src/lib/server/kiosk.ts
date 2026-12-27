import { FACE_ONLY_TEXT, parentMayAct } from '#lib/roles.js';
import type { RequestEvent } from '@sveltejs/kit';
import { KIOSK_AS } from '#lib/kiosk.js';
import type { Device, Family, Member } from './db/schema.js';
import { getKioskMember, requireDevice } from './auth.js';
import { FormError } from './validation.js';

export const OTHER_MEMBER =
	'Gerade ist jemand anderes angemeldet. Bitte tippe noch einmal auf dein Bild.';

/** Für wen das Tablet die Aktion hält (leer: niemand; null: nicht mitgeschickt) */
async function expectedMember(event: RequestEvent): Promise<string | null> {
	const type = event.request.headers.get('content-type') ?? '';
	if (!type.includes('form')) return null;
	try {
		const value = (await event.request.clone().formData()).get(KIOSK_AS);
		return typeof value === 'string' ? value : null;
	} catch {
		return null;
	}
}

/**
 * Wer am Tablet handelt. Schickt das Tablet mit, für wen es die Aktion hält, und ist auf dem
 * Server inzwischen jemand anderes angemeldet (oder niemand), zählt die Aktion für niemanden.
 */
export async function kioskActor(event: RequestEvent) {
	const { device, family } = requireDevice(event);
	const [member, expected] = await Promise.all([getKioskMember(device), expectedMember(event)]);
	const mismatch = expected !== null && expected !== (member?.id ?? '');
	return { device, family, member: mismatch ? null : member, mismatch };
}

/** Schreibende Aktionen am Tablet brauchen ein per Avatar/PIN angemeldetes Mitglied. */
export async function requireKioskMember(
	event: RequestEvent
): Promise<{ device: Device; family: Family; member: Member }> {
	const { device, family, member, mismatch } = await kioskActor(event);
	if (mismatch) throw new FormError(OTHER_MEMBER);
	if (!member) throw new FormError('Bitte zuerst unten auf dein Bild tippen und anmelden.');
	return { device, family, member };
}

/**
 * Elternaktion am Tablet: wirft mit Text, wenn es kein Elternteil ist – oder eins, das nur am
 * Gesicht erkannt wurde (dann PIN oder Stimme).
 */
export function assertKioskParent(device: Device, member: Member, notParent: string) {
	if (member.role !== 'parent') throw new FormError(notParent);
	if (!parentMayAct(member, device.activeMemberVia)) throw new FormError(FACE_ONLY_TEXT);
}
