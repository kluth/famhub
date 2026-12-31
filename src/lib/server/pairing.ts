import { and, eq, gt, isNotNull, isNull, lt } from 'drizzle-orm';
import type { RequestEvent } from '@sveltejs/kit';
import { db } from './db';
import { devicePairings, devices } from './db/schema';
import { generatePairingCode, generateToken, hashToken, normalizePairingCode } from './crypto';
import { PAIRING_COOKIE, findPendingPairing, secureCookies, setDeviceCookie } from './auth';
import { publish } from './events';
import { isDeviceKind, type DeviceKind } from '#lib/tv.js';
import { profileForKind } from '#lib/device-profile.js';

export const PAIRING_TTL_MS = 10 * 60 * 1000;

export type PairingState =
	{ status: 'paired' } | { status: 'pending'; code: string; expiresAt: Date };

/**
 * Kopplungszustand des Tablets ermitteln:
 * - bestätigt → Gerät anlegen, Geräte-Cookie setzen
 * - offen → bestehenden Code zurückgeben
 * - nichts/abgelaufen → neuen Code erzeugen (nur wenn create=true)
 */
export async function getOrAdvancePairing(
	{ cookies, url }: Pick<RequestEvent, 'cookies' | 'url'>,
	create = true
): Promise<PairingState | null> {
	const secure = secureCookies(url);
	const secret = cookies.get(PAIRING_COOKIE);
	const pairing = secret ? await findPendingPairing(secret) : null;

	if (pairing?.familyId) {
		const token = generateToken();
		// Erst die Kopplung verbrauchen: Nur eine von mehreren gleichzeitigen Anfragen legt ein Gerät an
		const claimed = await db.transaction(async (tx) => {
			const deleted = await tx
				.delete(devicePairings)
				.where(eq(devicePairings.id, pairing.id))
				.returning({ id: devicePairings.id });
			if (deleted.length === 0) return false;
			// „Ersetzt Tablet X“ (P14): Profil übernehmen, das alte Gerät abmelden
			const [old] = pairing.replacesDeviceId
				? await tx
						.update(devices)
						.set({ revokedAt: new Date(), activeMemberId: null, activeMemberExpiresAt: null })
						.where(
							and(
								eq(devices.id, pairing.replacesDeviceId),
								eq(devices.familyId, pairing.familyId!),
								isNull(devices.revokedAt)
							)
						)
						.returning({ profile: devices.profile })
				: [];
			const kind = isDeviceKind(pairing.deviceKind) ? pairing.deviceKind : 'tablet';
			await tx.insert(devices).values({
				familyId: pairing.familyId!,
				name: pairing.deviceName || (kind === 'tv' ? 'Fernseher' : 'Tablet'),
				tokenHash: hashToken(token),
				profile: old?.profile ?? (kind === 'tv' ? profileForKind('tv') : null),
				lastDay: pairing.deviceLastDay,
				expiresAt: pairing.deviceExpiresAt
			});
			return true;
		});
		if (!claimed) return null;
		publish(pairing.familyId, 'devices');
		setDeviceCookie(cookies, token, secure);
		cookies.delete(PAIRING_COOKIE, { path: '/', secure });
		return { status: 'paired' };
	}

	if (pairing) return { status: 'pending', code: pairing.code, expiresAt: pairing.expiresAt };
	if (!create) return null;

	// Abgelaufene Kopplungen aufräumen
	await db.delete(devicePairings).where(lt(devicePairings.expiresAt, new Date()));

	const newSecret = generateToken();
	const expiresAt = new Date(Date.now() + PAIRING_TTL_MS);
	for (let attempt = 0; attempt < 5; attempt++) {
		const code = generatePairingCode();
		const inserted = await db
			.insert(devicePairings)
			.values({ code, secretHash: hashToken(newSecret), expiresAt })
			.onConflictDoNothing({ target: devicePairings.code })
			.returning({ id: devicePairings.id });
		if (inserted.length) {
			cookies.set(PAIRING_COOKIE, newSecret, {
				path: '/',
				httpOnly: true,
				sameSite: 'lax',
				secure,
				maxAge: PAIRING_TTL_MS / 1000
			});
			return { status: 'pending', code, expiresAt };
		}
	}
	throw new Error('Konnte keinen eindeutigen Kopplungscode erzeugen');
}

/** Ein Elternteil bestätigt den am Tablet angezeigten Code. */
export async function approvePairing(opts: {
	code: string;
	familyId: string;
	userId: string;
	deviceName: string;
	/** Gerät derselben Familie, das ersetzt wird */
	replacesDeviceId?: string | null;
	kind?: DeviceKind;
	/** Kopplung auf Zeit: letzter Tag und Ablauf */
	lastDay?: string | null;
	expiresAt?: Date | null;
}): Promise<boolean> {
	const updated = await db
		.update(devicePairings)
		.set({
			familyId: opts.familyId,
			approvedByUserId: opts.userId,
			deviceName: opts.deviceName,
			replacesDeviceId: opts.replacesDeviceId ?? null,
			deviceKind: opts.kind ?? 'tablet',
			deviceLastDay: opts.lastDay ?? null,
			deviceExpiresAt: opts.expiresAt ?? null
		})
		.where(
			and(
				eq(devicePairings.code, normalizePairingCode(opts.code)),
				isNull(devicePairings.familyId),
				gt(devicePairings.expiresAt, new Date())
			)
		)
		.returning({ id: devicePairings.id });
	return updated.length === 1;
}

/**
 * Kopplungen auf Zeit (Urlaubsgerät): nach dem letzten Tag wird das Gerät gelöscht. Der
 * Schlüssel gilt schon ab Ablauf nicht mehr (validateDeviceToken), das hier räumt auf.
 */
export async function deleteExpiredDevices(now = new Date()) {
	const gone = await db
		.delete(devices)
		.where(and(isNotNull(devices.expiresAt), lt(devices.expiresAt, now)))
		.returning({ familyId: devices.familyId });
	for (const familyId of new Set(gone.map((d) => d.familyId))) publish(familyId, 'devices');
	return gone.length;
}
