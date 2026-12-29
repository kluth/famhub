/**
 * Kinderkonto aufs eigene Handy (P18): Eltern zeigen einen QR-Code, das Handy des Kindes ist
 * danach als dieses Kind angemeldet – ohne E-Mail und Passwort. Jederzeit widerrufbar.
 */
import { and, eq, inArray } from 'drizzle-orm';
import { renderSVG } from 'uqr';
import { db } from './db/index.js';
import { members, users } from './db/schema.js';
import { generateToken, hashSecret, hashToken } from './crypto.js';
import { createSession } from './auth.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError, raw } from './validation.js';

const UUID = /^[0-9a-f-]{36}$/i;

async function childOf(familyId: string, memberId: string) {
	if (!UUID.test(memberId)) return null;
	const [child] = await db
		.select()
		.from(members)
		.where(
			and(eq(members.id, memberId), eq(members.familyId, familyId), eq(members.role, 'child'))
		);
	return child ?? null;
}

/** Kinder und ob sie FamHub auf dem eigenen Handy haben */
export async function childPhones(familyId: string) {
	const rows = await db
		.select({ id: members.id, userId: members.userId })
		.from(members)
		.where(and(eq(members.familyId, familyId), eq(members.role, 'child')));
	return rows.map((r) => ({ id: r.id, onPhone: !!r.userId }));
}

/** Einmal-Link (und QR) zum Anmelden des Kinderhandys; ein neuer Link macht den alten ungültig */
export async function childPhoneLink(familyId: string, form: FormData, origin: string) {
	const child = await childOf(familyId, raw(form, 'id'));
	if (!child) throw new FormError('Kind nicht gefunden.');
	const token = generateToken();
	await db
		.update(members)
		.set({ guestTokenHash: hashToken(token) })
		.where(eq(members.id, child.id));
	const url = `${origin}/kind/${token}`;
	return { id: child.id, url, svg: renderSVG(url, { border: 2 }) };
}

/** Link einlösen: legt ein Konto ohne Passwort an (oder nimmt das bestehende) und meldet an */
export async function redeemChildLink(token: string) {
	if (!/^[A-Za-z0-9_-]{30,60}$/.test(token)) return null;
	const [child] = await db
		.select()
		.from(members)
		.where(and(eq(members.guestTokenHash, hashToken(token)), eq(members.role, 'child')));
	if (!child) return null;
	let userId = child.userId;
	if (!userId) {
		const [user] = await db
			.insert(users)
			.values({
				// Nie für die Anmeldung nutzbar: keine echte Adresse, zufälliges Passwort
				email: `kind-${child.id}@kind.famhub.invalid`,
				passwordHash: await hashSecret(generateToken()),
				displayName: child.displayName
			})
			.returning({ id: users.id });
		userId = user.id;
	}
	await db.update(members).set({ userId, guestTokenHash: null }).where(eq(members.id, child.id));
	const session = await createSession(userId, child.familyId, 'Eigenes Handy (QR-Code)');
	publish(child.familyId, 'members');
	notify(
		{ familyId: child.familyId, onlyParents: true },
		{
			kind: 'family',
			title: `📱 ${child.displayName} hat FamHub jetzt auf dem eigenen Handy`,
			body: 'Unter Mitglieder lässt sich das Handy jederzeit wieder trennen.',
			url: '/app/members',
			tag: `child-phone-${child.id}`
		}
	);
	return { child, session };
}

/** Handy trennen: Konto und alle Sitzungen weg, das Kind bleibt in der Familie */
export async function disconnectChildPhone(familyId: string, form: FormData) {
	const child = await childOf(familyId, raw(form, 'id'));
	if (!child) throw new FormError('Kind nicht gefunden.');
	await db
		.update(members)
		.set({ userId: null, guestTokenHash: null })
		.where(eq(members.id, child.id));
	// Nur Konten löschen, die FamHub selbst fürs Kinderhandy angelegt hat
	if (child.userId) {
		const [user] = await db
			.select({ id: users.id, email: users.email })
			.from(users)
			.where(inArray(users.id, [child.userId]));
		if (user?.email.endsWith('@kind.famhub.invalid')) {
			await db.delete(users).where(eq(users.id, user.id));
		}
	}
	publish(familyId, 'members');
	return child.displayName;
}
