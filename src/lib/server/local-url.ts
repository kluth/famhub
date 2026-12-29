/**
 * Lokale Ausweichadresse (P14): Ticket fürs Tablet, Anmeldung unter der lokalen Adresse,
 * erlaubte Ursprünge für den CSRF-Schutz und „Geht die Hauptadresse wieder?“.
 */
import { and, eq, gt, isNotNull, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { devices, families } from './db/schema.js';
import { generateToken, hashToken } from './crypto.js';

/** So lange gilt ein Ticket; das Tablet holt sich täglich ein neues */
const TICKET_MS = 14 * 24 * 60 * 60_000;
const CACHE_MS = 60_000;
let cache: { at: number; origins: string[] } | null = null;

export function forgetLocalOrigins() {
	cache = null;
}

async function localOrigins(): Promise<string[]> {
	if (cache && Date.now() - cache.at < CACHE_MS) return cache.origins;
	const rows = await db
		.select({ url: families.localUrl })
		.from(families)
		.where(and(isNotNull(families.localUrl), isNull(families.disabledAt)));
	cache = { at: Date.now(), origins: rows.flatMap((r) => (r.url ? [r.url] : [])) };
	return cache.origins;
}

/** Eingetragene lokale Adressen, unter denen diese Anfrage gerade ankommt (Host-Kopf) */
export async function localOriginsFor(host: string | null): Promise<string[]> {
	if (!host) return [];
	const all = await localOrigins();
	return all.filter((o) => {
		try {
			return new URL(o).host === host.toLowerCase();
		} catch {
			return false;
		}
	});
}

export async function issueTicket(deviceId: string, now = new Date()): Promise<string> {
	const token = generateToken();
	await db
		.update(devices)
		.set({ handoffHash: hashToken(token), handoffExpiresAt: new Date(now.getTime() + TICKET_MS) })
		.where(eq(devices.id, deviceId));
	return token;
}

/** Ticket einlösen: neuer Geräteschlüssel für die lokale Adresse */
export async function redeemTicket(
	ticket: string,
	now = new Date()
): Promise<{ token: string; localUrl: string } | null> {
	if (!ticket) return null;
	const [row] = await db
		.select({ id: devices.id, localUrl: families.localUrl })
		.from(devices)
		.innerJoin(families, eq(devices.familyId, families.id))
		.where(
			and(
				eq(devices.handoffHash, hashToken(ticket)),
				gt(devices.handoffExpiresAt, now),
				isNull(devices.revokedAt),
				isNull(families.disabledAt),
				isNotNull(families.localUrl)
			)
		);
	if (!row?.localUrl) return null;
	const token = generateToken();
	await db
		.update(devices)
		.set({ altTokenHash: hashToken(token) })
		.where(eq(devices.id, row.id));
	return { token, localUrl: row.localUrl };
}

/** Ist die Hauptadresse (wieder) erreichbar? Kurzer Blick auf /healthz */
export async function primaryReachable(origin: string): Promise<boolean> {
	try {
		const res = await fetch(`${origin}/healthz`, { signal: AbortSignal.timeout(3000) });
		return res.ok;
	} catch {
		return false;
	}
}
