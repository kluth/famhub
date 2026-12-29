/**
 * Reste, Angebrochenes und Grundvorrat (P9). Reste und Angebrochenes landen im Vorrat mit
 * geschätzter Haltbarkeit (und damit in Erinnerungen und Essensvorschlägen). Der Grundvorrat
 * hat kein MHD, sondern einen Füllstand oder Bestand; wird er knapp, kommt er auf die Liste.
 */
import { and, asc, eq, gt, lt, or, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { events, families, pantryItems, shoppingLists, staples } from './db/schema.js';
import { publish } from './events.js';
import { FormError } from './validation.js';
import { addPantryItem } from './pantry.js';
import { addItem } from './shopping.js';
import { todayFor } from './today.js';
import { addDays } from '#lib/chores/schedule.js';
import {
	MAX_STAPLES,
	MAX_STAPLE_COUNT,
	STAPLE_NAME_MAX,
	capitalize,
	estimateShelfDays,
	isStapleLevel,
	sameStaple,
	stapleNeedsRestock,
	stockName,
	type StapleLevel
} from '#lib/stock.js';
import type { Family } from './db/schema.js';

type Fam = Pick<Family, 'id' | 'timezone'>;

/** Reste oder Angebrochenes mit geschätzter Haltbarkeit in den Vorrat */
export async function addStock(
	family: Fam,
	memberId: string | null,
	input: { name: string; kind: 'leftover' | 'opened'; days?: number | null }
) {
	const today = todayFor(family);
	const days = input.days ?? estimateShelfDays(input.name, input.kind);
	const item = await addPantryItem({
		familyId: family.id,
		name: stockName(capitalize(input.name.trim()), input.kind),
		quantity: '',
		barcode: '',
		expiresOn: addDays(today, days),
		today,
		memberId
	});
	await db.update(pantryItems).set({ kind: input.kind }).where(eq(pantryItems.id, item.id));
	return { id: item.id, name: item.name, expiresOn: item.expiresOn, days };
}

/** Reste und Angebrochenes, die noch nicht abgelaufen sind (bald Ablaufendes zuerst) */
export async function listStock(familyId: string, today: string) {
	return db
		.select({
			id: pantryItems.id,
			name: pantryItems.name,
			kind: pantryItems.kind,
			expiresOn: pantryItems.expiresOn
		})
		.from(pantryItems)
		.where(
			and(
				eq(pantryItems.familyId, familyId),
				or(eq(pantryItems.kind, 'leftover'), eq(pantryItems.kind, 'opened')),
				sql`${pantryItems.expiresOn} >= ${addDays(today, -1)}`
			)
		)
		.orderBy(asc(pantryItems.expiresOn));
}

// --- Grundvorrat ---------------------------------------------------------------

export async function listStaples(familyId: string) {
	return db
		.select({
			id: staples.id,
			name: staples.name,
			level: staples.level,
			count: staples.count,
			minCount: staples.minCount
		})
		.from(staples)
		.where(eq(staples.familyId, familyId))
		.orderBy(asc(staples.name));
}

export type Staple = Awaited<ReturnType<typeof listStaples>>[number];

function cleanCount(value: string, field: string): number | null {
	const text = value.trim();
	if (!text) return null;
	if (!/^\d{1,3}$/.test(text)) throw new FormError('Bitte eine ganze Zahl.', field);
	const n = Number(text);
	if (n > MAX_STAPLE_COUNT) throw new FormError(`Höchstens ${MAX_STAPLE_COUNT}.`, field);
	return n;
}

/** Kommt bald Besuch? (Besuchsmodus an oder ein passender Termin in den nächsten 3 Tagen) */
export async function guestsSoon(family: Fam, now = new Date()): Promise<boolean> {
	const [fam] = await db
		.select({ visitorsUntil: families.visitorsUntil })
		.from(families)
		.where(eq(families.id, family.id));
	if (fam?.visitorsUntil && fam.visitorsUntil > now) return true;
	const soon = await db
		.select({ title: events.title })
		.from(events)
		.where(
			and(
				eq(events.familyId, family.id),
				gt(events.startAt, now),
				lt(events.startAt, new Date(now.getTime() + 3 * 86_400_000))
			)
		)
		.limit(100);
	return soon.some((e) =>
		/besuch|gäste|gaeste|party|feier|übernacht|uebernacht|grillen|kindergeburtstag/i.test(e.title)
	);
}

/** Erste Einkaufsliste der Familie (für Nachkauf aus dem Grundvorrat) */
async function defaultList(familyId: string) {
	const [list] = await db
		.select({ id: shoppingLists.id, name: shoppingLists.name })
		.from(shoppingLists)
		.where(eq(shoppingLists.familyId, familyId))
		.orderBy(asc(shoppingLists.position), asc(shoppingLists.createdAt))
		.limit(1);
	return list ?? null;
}

/** Knapp? Dann auf die Liste (doppelt wird zusammengeführt). Gibt den Listennamen zurück. */
async function restockIfNeeded(
	family: Fam,
	staple: Staple,
	memberId: string | null,
	guests: boolean
): Promise<string | null> {
	if (!stapleNeedsRestock(staple, guests)) return null;
	const list = await defaultList(family.id);
	if (!list) return null;
	await addItem({ familyId: family.id, listId: list.id, input: staple.name, memberId });
	return list.name;
}

export async function saveStaple(
	family: Fam,
	memberId: string | null,
	id: string | null,
	input: { name: string; level: string; count: string; minCount: string }
) {
	const name = capitalize(input.name.trim().replace(/\s+/g, ' '));
	if (!name) throw new FormError('Was gehört zum Grundvorrat?', 'name');
	if (name.length > STAPLE_NAME_MAX) {
		throw new FormError(`Höchstens ${STAPLE_NAME_MAX} Zeichen.`, 'name');
	}
	const level: StapleLevel = isStapleLevel(input.level) ? input.level : 'full';
	const count = cleanCount(input.count, 'count');
	const minCount = cleanCount(input.minCount, 'minCount');
	const all = await listStaples(family.id);
	const clash = all.find((s) => s.id !== id && s.name.toLowerCase() === name.toLowerCase());
	if (clash) throw new FormError(`${clash.name} steht schon im Grundvorrat.`, 'name');
	let staple: Staple;
	if (id) {
		const [row] = await db
			.update(staples)
			.set({ name, level, count, minCount, updatedAt: new Date() })
			.where(and(eq(staples.id, id), eq(staples.familyId, family.id)))
			.returning();
		if (!row) throw new FormError('Nicht mehr im Grundvorrat.');
		staple = row;
	} else {
		if (all.length >= MAX_STAPLES) throw new FormError('Der Grundvorrat ist voll.');
		const [row] = await db
			.insert(staples)
			.values({ familyId: family.id, name, level, count, minCount })
			.returning();
		staple = row;
	}
	const listed = await restockIfNeeded(family, staple, memberId, await guestsSoon(family));
	publish(family.id, 'shopping');
	return { name: staple.name, listed };
}

export async function setStapleLevel(
	family: Fam,
	memberId: string | null,
	id: string,
	level: string
) {
	if (!isStapleLevel(level)) throw new FormError('Diesen Füllstand gibt es nicht.');
	const [row] = await db
		.update(staples)
		.set({ level, ...(level === 'full' ? { count: null } : {}), updatedAt: new Date() })
		.where(and(eq(staples.id, id), eq(staples.familyId, family.id)))
		.returning();
	if (!row) throw new FormError('Nicht mehr im Grundvorrat.');
	const listed = await restockIfNeeded(family, row, memberId, await guestsSoon(family));
	publish(family.id, 'shopping');
	return { name: row.name, listed };
}

export async function deleteStaple(familyId: string, id: string) {
	if (!/^[0-9a-f-]{36}$/i.test(id)) throw new FormError('Nicht mehr im Grundvorrat.');
	await db.delete(staples).where(and(eq(staples.id, id), eq(staples.familyId, familyId)));
	publish(familyId, 'shopping');
}

/**
 * Per Sprache: Füllstand oder Bestand setzen. Unbekanntes wird angelegt, wenn es knapp ist
 * („Mehl wird knapp“ legt Mehl an), ein Bestand nur für Bekanntes.
 */
export async function speakStaple(
	family: Fam,
	memberId: string | null,
	input: { name: string; level?: StapleLevel; count?: number }
): Promise<{ name: string; listed: string | null; known: boolean } | null> {
	const all = await listStaples(family.id);
	const hit = all.find((s) => sameStaple(s.name, input.name));
	if (!hit && input.level === undefined) return null;
	const guests = await guestsSoon(family);
	let row: Staple;
	if (hit) {
		const [updated] = await db
			.update(staples)
			.set({
				...(input.level !== undefined
					? { level: input.level, ...(input.level === 'full' ? { count: null } : {}) }
					: {}),
				...(input.count !== undefined ? { count: input.count } : {}),
				updatedAt: new Date()
			})
			.where(eq(staples.id, hit.id))
			.returning();
		row = updated;
	} else {
		if (all.length >= MAX_STAPLES) throw new FormError('Der Grundvorrat ist voll.');
		const [created] = await db
			.insert(staples)
			.values({
				familyId: family.id,
				name: capitalize(input.name).slice(0, STAPLE_NAME_MAX),
				level: input.level ?? 'full'
			})
			.returning();
		row = created;
	}
	const listed = await restockIfNeeded(family, row, memberId, guests);
	publish(family.id, 'shopping');
	return { name: row.name, listed, known: !!hit };
}

/** Steht auf der Einkaufsliste (per Sprache „… ist alle“): passender Grundvorrat ist leer */
export async function staplesOnList(familyId: string, names: string[]) {
	if (!names.length) return;
	const all = await listStaples(familyId);
	const hits = all.filter(
		(s) => (s.level === 'full' || s.level === 'half') && names.some((n) => sameStaple(s.name, n))
	);
	for (const hit of hits) {
		await db
			.update(staples)
			.set({ level: 'empty', updatedAt: new Date() })
			.where(eq(staples.id, hit.id));
	}
	if (hits.length) publish(familyId, 'shopping');
}

/** Für die Vorrat-Seite: Grundvorrat mit Nachkauf-Bedarf, Reste und Angebrochenes */
export async function stockOverview(family: Fam) {
	const today = todayFor(family);
	const [list, guests, stock] = await Promise.all([
		listStaples(family.id),
		guestsSoon(family),
		listStock(family.id, today)
	]);
	return {
		guests,
		staples: list.map((s) => ({ ...s, needs: stapleNeedsRestock(s, guests) })),
		stock
	};
}
