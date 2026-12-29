import { and, eq, isNotNull, lte } from 'drizzle-orm';
import { renderSVG } from 'uqr';
import { db } from './db/index.js';
import { biometricSamples, devices, members, users } from './db/schema.js';
import { generateToken, hashSecret, hashToken } from './crypto.js';
import { createSession } from './auth.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import { zonedToUtc } from '#lib/time.js';
import { MAX_GUEST_DAYS } from '#lib/roles.js';
import { isValidAvatar, isValidColor } from '#lib/profile.js';
import type { Family } from './db/schema.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** „Bis wann?“ als Tagesende in der Zeitzone der Familie, höchstens `MAX_GUEST_DAYS` */
export function parseGuestUntil(form: FormData, family: Family, now = new Date()) {
	const day = raw(form, 'until');
	if (!DAY.test(day)) throw new FormError('Bitte ein Datum wählen.', 'until');
	const until = zonedToUtc(day, '23:59', family.timezone);
	if (!(until > now)) throw new FormError('Das Datum liegt in der Vergangenheit.', 'until');
	if (until.getTime() - now.getTime() > MAX_GUEST_DAYS * 86_400_000) {
		throw new FormError(`Höchstens ${MAX_GUEST_DAYS} Tage am Stück.`, 'until');
	}
	return until;
}

export async function addGuest(family: Family, form: FormData) {
	const displayName = str(form, 'displayName', { label: 'Name', max: 40 });
	const avatar = str(form, 'avatar', { label: 'Avatar' });
	const color = str(form, 'color', { label: 'Farbe' });
	if (!isValidAvatar(avatar)) throw new FormError('Bitte einen Avatar auswählen.');
	if (!isValidColor(color)) throw new FormError('Bitte eine Farbe auswählen.');
	const guestUntil = parseGuestUntil(form, family);
	const [guest] = await db
		.insert(members)
		.values({ familyId: family.id, role: 'guest', displayName, avatar, color, guestUntil })
		.returning();
	publish(family.id, 'members');
	return guest;
}

async function guestOf(familyId: string, memberId: string) {
	if (!/^[0-9a-f-]{36}$/i.test(memberId)) return null;
	const [guest] = await db
		.select()
		.from(members)
		.where(
			and(eq(members.id, memberId), eq(members.familyId, familyId), eq(members.role, 'guest'))
		);
	return guest ?? null;
}

export async function extendGuest(family: Family, form: FormData) {
	const guest = await guestOf(family.id, raw(form, 'id'));
	if (!guest) throw new FormError('Gast nicht gefunden.');
	await db
		.update(members)
		.set({ guestUntil: parseGuestUntil(form, family) })
		.where(eq(members.id, guest.id));
	publish(family.id, 'members');
}

/** Link fürs eigene Handy: als QR zum Abscannen; gilt einmal und bis zum Ablauf */
export async function guestLink(familyId: string, memberId: string, origin: string) {
	const guest = await guestOf(familyId, memberId);
	if (!guest) throw new FormError('Gast nicht gefunden.');
	const token = generateToken();
	await db
		.update(members)
		.set({ guestTokenHash: hashToken(token) })
		.where(eq(members.id, guest.id));
	const url = `${origin}/gast/${token}`;
	return { url, svg: renderSVG(url, { border: 2 }) };
}

/**
 * Link einlösen: legt ein Konto ohne Passwort an (oder nimmt das bestehende) und meldet das
 * Handy an. Das Konto endet mit dem Gastzugang.
 */
export async function redeemGuestLink(token: string, now = new Date()) {
	if (!/^[A-Za-z0-9_-]{30,60}$/.test(token)) return null;
	const [guest] = await db
		.select()
		.from(members)
		.where(and(eq(members.guestTokenHash, hashToken(token)), eq(members.role, 'guest')));
	if (!guest?.guestUntil || guest.guestUntil <= now) return null;
	let userId = guest.userId;
	if (!userId) {
		const [user] = await db
			.insert(users)
			.values({
				// Nie für die Anmeldung nutzbar: keine echte Adresse, zufälliges Passwort
				email: `gast-${guest.id}@gast.famhub.invalid`,
				passwordHash: await hashSecret(generateToken()),
				displayName: guest.displayName
			})
			.returning({ id: users.id });
		userId = user.id;
	}
	await db.update(members).set({ userId, guestTokenHash: null }).where(eq(members.id, guest.id));
	const session = await createSession(userId, guest.familyId, 'Gastzugang (QR-Code)');
	publish(guest.familyId, 'members');
	return { guest, session };
}

/**
 * Zugang beenden: Konto und Sitzungen weg, Gesicht und Stimme gelöscht, am Tablet abgemeldet.
 * Der Eintrag bleibt (abgelaufen), damit Protokoll und Verlauf den Namen behalten.
 */
export async function endGuest(memberId: string, familyId: string) {
	const [guest] = await db
		.select()
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.role, 'guest')));
	if (!guest) return;
	const ended = new Date();
	await db
		.update(members)
		.set({
			userId: null,
			guestTokenHash: null,
			pinHash: null,
			guestUntil: guest.guestUntil && guest.guestUntil < ended ? guest.guestUntil : ended
		})
		.where(eq(members.id, guest.id));
	if (guest.userId) await db.delete(users).where(eq(users.id, guest.userId));
	await db.delete(biometricSamples).where(eq(biometricSamples.memberId, guest.id));
	await db
		.update(devices)
		.set({ activeMemberId: null, activeMemberExpiresAt: null, activeMemberVia: null })
		.where(eq(devices.activeMemberId, guest.id));
	publish(familyId, 'members');
}

export async function endGuestNow(familyId: string, form: FormData) {
	const guest = await guestOf(familyId, raw(form, 'id'));
	if (!guest) throw new FormError('Gast nicht gefunden.');
	await endGuest(guest.id, familyId);
}

/** Stündlich: abgelaufene Gäste aufräumen (Merkmale, Konto, Tablet) */
export async function expireGuests(now = new Date()) {
	const due = await db
		.select({ id: members.id, familyId: members.familyId })
		.from(members)
		.where(and(eq(members.role, 'guest'), lte(members.guestUntil, now)));
	for (const g of due) {
		const [left] = await db
			.select({ id: biometricSamples.id })
			.from(biometricSamples)
			.where(eq(biometricSamples.memberId, g.id))
			.limit(1);
		const [withUser] = await db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.id, g.id), isNotNull(members.userId)));
		if (left || withUser) await endGuest(g.id, g.familyId);
	}
}

/** Gäste der Familie für die Verwaltung, auch abgelaufene der letzten 30 Tage */
export async function listGuests(familyId: string, now = new Date()) {
	const rows = await db
		.select()
		.from(members)
		.where(and(eq(members.familyId, familyId), eq(members.role, 'guest')));
	const cutoff = now.getTime() - 30 * 86_400_000;
	return rows.filter((g) => !g.guestUntil || g.guestUntil.getTime() > cutoff);
}
