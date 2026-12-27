/**
 * Paketverfolgung: Sendungen merken, bei DHL (offizielle API, kostenloser Schlüssel aus dem
 * DHL-Entwicklerportal, in der Web-Oberfläche hinterlegt) den Stand abfragen und melden,
 * wenn ein Paket in Zustellung ist oder angekommen. Andere Dienste haben keine frei
 * nutzbare Schnittstelle – dort gibt es einen Link und „Ist da“ zum Abhaken.
 */
import { and, asc, eq, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { canSee } from '#lib/presence.js';
import type { Viewer } from '#lib/calendar/filters.js';
import { DHL_API_URL } from '$app/env/private';
import { db } from './db/index.js';
import { families, members, parcels, type Parcel } from './db/schema.js';
import { decryptToken, encryptToken } from './google/crypto.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError, raw, str } from './validation.js';
import { hourIn, isNightHour } from '#lib/time.js';
import {
	CARRIERS,
	DELIVERED_KEEP_DAYS,
	MANUAL_KEEP_DAYS,
	MAX_PARCELS,
	PARCEL_LABEL_MAX,
	cleanNumber,
	guessCarrier,
	isCarrier,
	parseDhl,
	type Carrier,
	type TrackResult
} from '#lib/parcels.js';

const UUID = /^[0-9a-f-]{36}$/i;
/** Tagsüber alle 30 Minuten nachsehen */
const CHECK_EVERY_MS = 30 * 60_000;
/** DHL erlaubt höchstens eine Abfrage pro Sekunde */
const DHL_GAP_MS = 1100;
const DAY_MS = 86_400_000;

class DhlError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

async function dhlTrack(key: string, number: string): Promise<TrackResult | null> {
	const res = await fetch(
		`${DHL_API_URL}/track/shipments?trackingNumber=${encodeURIComponent(number)}&language=de`,
		{
			headers: { 'DHL-API-Key': key, accept: 'application/json' },
			signal: AbortSignal.timeout(15_000)
		}
	);
	if (res.status === 404) return null;
	if (res.status === 401 || res.status === 403) {
		throw new DhlError('DHL lehnt den Schlüssel ab.', res.status);
	}
	if (res.status === 429) throw new DhlError('DHL: zu viele Abfragen heute.', 429);
	if (!res.ok) throw new DhlError(`DHL antwortet mit Fehler ${res.status}.`, res.status);
	return parseDhl(await res.json());
}

/** Ohne `viewer` alle (Abfrage beim Dienst); sonst ohne die, die vor ihm geheim sind */
export async function listParcels(familyId: string, viewer?: Viewer) {
	const rows = await db
		.select()
		.from(parcels)
		.where(eq(parcels.familyId, familyId))
		.orderBy(asc(parcels.createdAt));
	return viewer ? rows.filter((p) => canSee(p, viewer)) : rows;
}

export type ParcelInput = {
	number: string;
	carrier: Carrier;
	label: string | null;
	memberId: string | null;
	gift: boolean;
};

export function parseParcelForm(form: FormData): ParcelInput {
	const number = cleanNumber(raw(form, 'number'));
	if (!number) throw new FormError('Das sieht nicht nach einer Sendungsnummer aus.', 'number');
	const chosen = raw(form, 'carrier');
	const carrier = chosen && isCarrier(chosen) ? chosen : guessCarrier(number);
	const label = str(form, 'label', {
		label: 'Was ist drin',
		max: PARCEL_LABEL_MAX,
		optional: true
	});
	const memberId = raw(form, 'memberId');
	return {
		number,
		carrier,
		label: label || null,
		memberId: memberId && UUID.test(memberId) ? memberId : null,
		gift: form.has('gift')
	};
}

export async function addParcel(
	familyId: string,
	addedBy: string | null,
	input: ParcelInput & { hiddenFrom?: string[] }
) {
	if (input.memberId) {
		const [m] = await db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.id, input.memberId), eq(members.familyId, familyId)));
		if (!m) throw new FormError('Unbekanntes Familienmitglied.');
	}
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(parcels)
		.where(eq(parcels.familyId, familyId));
	if (count >= MAX_PARCELS) throw new FormError('Es werden schon sehr viele Pakete verfolgt.');
	const [row] = await db
		.insert(parcels)
		.values({ familyId, addedByMemberId: addedBy, ...input })
		.onConflictDoNothing()
		.returning();
	if (!row) throw new FormError('Dieses Paket steht schon in der Liste.');
	publish(familyId, 'travel');
	await checkParcel(row).catch(() => undefined);
	return row;
}

/** „Ist da“ von Hand (für Dienste ohne Verfolgung oder wenn es schneller ging) */
export async function markDelivered(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.update(parcels)
		.set({ status: 'delivered', deliveredAt: new Date(), statusText: null, lastError: null })
		.where(and(eq(parcels.id, id), eq(parcels.familyId, familyId)));
	publish(familyId, 'travel');
}

export async function removeParcel(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(parcels).where(and(eq(parcels.id, id), eq(parcels.familyId, familyId)));
	publish(familyId, 'travel');
}

/** DHL-Schlüssel speichern – vorher mit einer Testabfrage prüfen */
export async function saveDhlKey(familyId: string, key: string) {
	const k = key.trim();
	if (!k) {
		await db.update(families).set({ dhlApiKey: null }).where(eq(families.id, familyId));
		publish(familyId, 'travel');
		return;
	}
	if (k.length > 200 || !/^[\w-]+$/.test(k))
		throw new FormError('Das sieht nicht nach einem DHL-Schlüssel aus.');
	try {
		// Eine erfundene Nummer: 404 heißt „Schlüssel gilt“, 401 „ungültig“
		await dhlTrack(k, '00340434000000000000');
	} catch (e) {
		if (e instanceof DhlError && (e.status === 401 || e.status === 403)) {
			throw new FormError('DHL lehnt diesen Schlüssel ab. Bitte den „API Key“ der App kopieren.');
		}
		if (!(e instanceof DhlError)) throw new FormError('DHL ist gerade nicht erreichbar.');
	}
	await db
		.update(families)
		.set({ dhlApiKey: await encryptToken(k) })
		.where(eq(families.id, familyId));
	publish(familyId, 'travel');
	const [fam] = await db.select().from(families).where(eq(families.id, familyId));
	for (const p of await listParcels(familyId)) {
		if (p.carrier === 'dhl' && p.status !== 'delivered') {
			await checkParcel(p, fam?.dhlApiKey ?? null).catch(() => undefined);
		}
	}
}

async function familyKey(familyId: string): Promise<string | null> {
	const [f] = await db
		.select({ key: families.dhlApiKey })
		.from(families)
		.where(eq(families.id, familyId));
	return f?.key ?? null;
}

/**
 * Ein Paket abfragen (nur DHL mit Schlüssel). Meldet „in Zustellung“ und „zugestellt“ an
 * die Eltern und an die Person, für die es ist.
 */
export async function checkParcel(p: Parcel, sealedKey?: string | null): Promise<void> {
	if (p.carrier !== 'dhl') return;
	const sealed = sealedKey === undefined ? await familyKey(p.familyId) : sealedKey;
	if (!sealed) return;
	let result: TrackResult | null = null;
	let error: string | null = null;
	try {
		result = await dhlTrack(await decryptToken(sealed), p.number);
		if (!result) error = 'DHL kennt diese Nummer (noch) nicht.';
	} catch (e) {
		error = e instanceof DhlError ? e.message : 'DHL ist gerade nicht erreichbar.';
	}
	const now = new Date();
	if (!result) {
		await db.update(parcels).set({ checkedAt: now, lastError: error }).where(eq(parcels.id, p.id));
		publish(p.familyId, 'travel');
		return;
	}
	await db
		.update(parcels)
		.set({
			status: result.status,
			statusText: result.statusText,
			location: result.location,
			expectedFrom: result.expectedFrom,
			expectedTo: result.expectedTo,
			deliveredAt: result.deliveredAt ?? (result.status === 'delivered' ? now : null),
			checkedAt: now,
			lastError: null
		})
		.where(eq(parcels.id, p.id));
	publish(p.familyId, 'travel');
	if (result.status !== p.status && (result.status === 'out' || result.status === 'delivered')) {
		await announce(p, result);
	}
}

async function announce(p: Parcel, result: TrackResult) {
	const [family] = await db
		.select({
			timezone: families.timezone,
			nightStart: families.nightStart,
			nightEnd: families.nightEnd
		})
		.from(families)
		.where(eq(families.id, p.familyId));
	if (!family) return;
	if (isNightHour(hourIn(new Date(), family.timezone), family.nightStart, family.nightEnd)) return;
	const parents = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.familyId, p.familyId), eq(members.role, 'parent')));
	const ids = new Set(parents.map((m) => m.id));
	// Geschenk: nie an die beschenkte Person (auch nicht, wenn sie ein Elternteil ist)
	if (p.gift && p.memberId) ids.delete(p.memberId);
	else if (p.memberId) ids.add(p.memberId);
	if (!ids.size) return;
	const name =
		(p.gift ? '🎁 ' : '') +
		(p.label ?? `Paket von ${isCarrier(p.carrier) ? CARRIERS[p.carrier].name : p.carrier}`);
	notify(
		{ familyId: p.familyId, memberIds: [...ids] },
		{
			kind: 'travel',
			title: result.status === 'out' ? `📦 Kommt heute: ${name}` : `📦 Angekommen: ${name}`,
			body: result.statusText ?? (result.status === 'out' ? 'In Zustellung' : 'Zugestellt'),
			url: '/app/parcels',
			tag: `parcel-${p.id}`
		}
	);
}

let refreshing = false;

/** Fällige DHL-Pakete abfragen und Altes aufräumen (läuft mit den Erinnerungen) */
export async function refreshParcels(now = new Date()) {
	if (refreshing) return;
	refreshing = true;
	try {
		await refreshDue(now);
	} finally {
		refreshing = false;
	}
}

async function refreshDue(now: Date) {
	await db
		.delete(parcels)
		.where(
			or(
				and(
					eq(parcels.status, 'delivered'),
					lt(parcels.deliveredAt, new Date(now.getTime() - DELIVERED_KEEP_DAYS * DAY_MS))
				),
				and(
					ne(parcels.carrier, 'dhl'),
					lt(parcels.createdAt, new Date(now.getTime() - MANUAL_KEEP_DAYS * DAY_MS))
				)
			)
		);
	const due = await db
		.select({ parcel: parcels, key: families.dhlApiKey, timezone: families.timezone })
		.from(parcels)
		.innerJoin(families, eq(families.id, parcels.familyId))
		.where(
			and(
				eq(parcels.carrier, 'dhl'),
				ne(parcels.status, 'delivered'),
				isNull(families.disabledAt),
				sql`${families.dhlApiKey} is not null`,
				or(
					isNull(parcels.checkedAt),
					lt(parcels.checkedAt, new Date(now.getTime() - CHECK_EVERY_MS))
				)
			)
		)
		.limit(20);
	for (const { parcel, key, timezone } of due) {
		const h = hourIn(now, timezone);
		if (h < 7 || h >= 21) continue;
		await checkParcel(parcel, key);
		await new Promise((r) => setTimeout(r, DHL_GAP_MS));
	}
}
