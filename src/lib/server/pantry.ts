/**
 * Vorrat mit Haltbarkeit: einräumen (per Strichcode oder Name), ans MHD erinnern und Rezepte
 * aus dem eigenen Rezeptbuch vorschlagen, die Ablaufendes aufbrauchen.
 */
import { and, asc, eq, isNull } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR, OPENFOODFACTS_API_URL } from '$app/env/private';
import { db } from './db/index.js';
import { barcodeNames, dishes, families, noticeLog, pantryItems } from './db/schema.js';
import { publish } from './events.js';
import { FormError } from './validation.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { hourIn } from '#lib/time.js';
import {
	MAX_PANTRY_ITEMS,
	MAX_PANTRY_NAME,
	PANTRY_USE_UP_DAYS,
	cleanBarcode,
	daysLeft,
	expiringSoon,
	useUpDishes
} from '#lib/pantry.js';

const MAX_QUANTITY = 30;
const LOOKUP_TIMEOUT_MS = 6000;
/** Unbekannte Codes nicht ständig neu nachschlagen */
const MISS_TTL = 24 * 60 * 60 * 1000;
const misses = new Map<string, number>();

function validDate(value: string, today: string): string {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
		throw new FormError('Bitte ein Datum wählen.', 'expiresOn');
	}
	const [y, m, d] = value.split('-').map(Number);
	const date = new Date(Date.UTC(y, m - 1, d));
	if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
		throw new FormError('Dieses Datum gibt es nicht.', 'expiresOn');
	}
	const days = daysLeft(value, today);
	if (days < -60 || days > 3650) throw new FormError('Das Datum passt nicht.', 'expiresOn');
	return value;
}

export async function listPantry(familyId: string) {
	return db
		.select({
			id: pantryItems.id,
			name: pantryItems.name,
			quantity: pantryItems.quantity,
			barcode: pantryItems.barcode,
			expiresOn: pantryItems.expiresOn
		})
		.from(pantryItems)
		.where(eq(pantryItems.familyId, familyId))
		.orderBy(asc(pantryItems.expiresOn), asc(pantryItems.name));
}

export type PantryEntry = Awaited<ReturnType<typeof listPantry>>[number];

export async function addPantryItem(opts: {
	familyId: string;
	name: string;
	quantity: string;
	barcode: string;
	expiresOn: string;
	today: string;
	memberId: string | null;
}) {
	const name = opts.name.trim().replace(/\s+/g, ' ');
	if (!name) throw new FormError('Was kommt in den Vorrat?', 'name');
	if (name.length > MAX_PANTRY_NAME) {
		throw new FormError(`Höchstens ${MAX_PANTRY_NAME} Zeichen.`, 'name');
	}
	const quantity = opts.quantity.trim().slice(0, MAX_QUANTITY) || null;
	const barcode = opts.barcode.trim() ? cleanBarcode(opts.barcode) : null;
	if (opts.barcode.trim() && !barcode) throw new FormError('Der Strichcode stimmt nicht.');
	const expiresOn = validDate(opts.expiresOn, opts.today);
	const existing = await db
		.select({ id: pantryItems.id })
		.from(pantryItems)
		.where(eq(pantryItems.familyId, opts.familyId));
	if (existing.length >= MAX_PANTRY_ITEMS) {
		throw new FormError('Der Vorrat ist voll – bitte erst Verbrauchtes austragen.');
	}
	const [item] = await db
		.insert(pantryItems)
		.values({
			familyId: opts.familyId,
			name,
			quantity,
			barcode,
			expiresOn,
			addedByMemberId: opts.memberId
		})
		.returning();
	// Einmal benannt, beim nächsten Scan sofort erkannt
	if (barcode) {
		await db
			.insert(barcodeNames)
			.values({ familyId: opts.familyId, barcode, name, quantity })
			.onConflictDoUpdate({
				target: [barcodeNames.familyId, barcodeNames.barcode],
				set: { name, quantity, updatedAt: new Date() }
			});
	}
	publish(opts.familyId, 'shopping');
	return item;
}

export async function setPantryDate(
	familyId: string,
	id: string,
	expiresOn: string,
	today: string
) {
	const date = validDate(expiresOn, today);
	const updated = await db
		.update(pantryItems)
		.set({ expiresOn: date })
		.where(and(eq(pantryItems.id, id), eq(pantryItems.familyId, familyId)))
		.returning({ id: pantryItems.id });
	if (!updated.length) throw new FormError('Nicht mehr im Vorrat.');
	publish(familyId, 'shopping');
}

export async function removePantryItem(familyId: string, id: string) {
	if (!/^[0-9a-f-]{36}$/i.test(id)) throw new FormError('Nicht mehr im Vorrat.');
	const deleted = await db
		.delete(pantryItems)
		.where(and(eq(pantryItems.id, id), eq(pantryItems.familyId, familyId)))
		.returning({ name: pantryItems.name });
	if (!deleted.length) throw new FormError('Nicht mehr im Vorrat.');
	publish(familyId, 'shopping');
	return deleted[0].name;
}

export type BarcodeHit = { name: string; quantity: string | null; source: 'family' | 'off' };

type OffProduct = {
	product_name_de?: unknown;
	product_name?: unknown;
	brands?: unknown;
	quantity?: unknown;
};

function text(value: unknown, max: number): string | null {
	return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

/** Name zu einem Strichcode: erst die eigene Familie, dann Open Food Facts */
export async function lookupBarcode(familyId: string, input: string): Promise<BarcodeHit | null> {
	const code = cleanBarcode(input);
	if (!code) throw new FormError('Der Strichcode stimmt nicht.');
	const [own] = await db
		.select({ name: barcodeNames.name, quantity: barcodeNames.quantity })
		.from(barcodeNames)
		.where(and(eq(barcodeNames.familyId, familyId), eq(barcodeNames.barcode, code)));
	if (own) return { ...own, source: 'family' };

	const missedAt = misses.get(code);
	if (missedAt && Date.now() - missedAt < MISS_TTL) return null;
	try {
		const res = await fetch(
			`${OPENFOODFACTS_API_URL}/api/v2/product/${code}.json?fields=product_name,product_name_de,brands,quantity`,
			{
				headers: { 'user-agent': 'FamHub/1.0 (selbst gehostetes Familien-Dashboard)' },
				signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS)
			}
		);
		if (res.status === 404) {
			misses.set(code, Date.now());
			return null;
		}
		if (!res.ok) return null;
		const body = (await res.json()) as { status?: unknown; product?: OffProduct };
		const product = body.product;
		const name = text(product?.product_name_de, 80) ?? text(product?.product_name, 80);
		if (body.status !== 1 || !product || !name) {
			misses.set(code, Date.now());
			return null;
		}
		const brand = text(product.brands, 80)?.split(',')[0].trim() ?? null;
		const full =
			brand && !name.toLocaleLowerCase('de-DE').includes(brand.toLocaleLowerCase('de-DE'))
				? `${brand} ${name}`
				: name;
		return {
			name: full.slice(0, MAX_PANTRY_NAME),
			quantity: text(product.quantity, MAX_QUANTITY),
			source: 'off'
		};
	} catch {
		return null;
	} finally {
		while (misses.size > 2000) misses.delete(misses.keys().next().value as string);
	}
}

/** Bald Ablaufendes und eigene Rezepte, die es aufbrauchen */
export async function pantryOverview(familyId: string, today: string) {
	const items = await listPantry(familyId);
	const soon = expiringSoon(items, today, PANTRY_USE_UP_DAYS);
	const recipes = soon.length
		? useUpDishes(
				soon.filter((i) => daysLeft(i.expiresOn, today) >= 0),
				await db
					.select({
						id: dishes.id,
						name: dishes.name,
						icon: dishes.icon,
						ingredients: dishes.ingredients
					})
					.from(dishes)
					.where(eq(dishes.familyId, familyId))
			)
		: [];
	return {
		items,
		soon,
		recipes: recipes.map((r) => ({
			id: r.dish.id,
			name: r.dish.name,
			icon: r.dish.icon,
			uses: r.uses
		}))
	};
}

/**
 * Abends (ab DAILY_NOTICE_HOUR): Was morgen abläuft, als Push an die Eltern – mit einem
 * Rezeptvorschlag zum Aufbrauchen, wenn das eigene Rezeptbuch einen hat.
 */
export async function sendPantryNotices(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const today = todayFor(family, now);
		const { soon, recipes } = await pantryOverview(family.id, today);
		const tomorrow = soon.filter((i) => daysLeft(i.expiresOn, today) === 1);
		if (!tomorrow.length) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `pantry:${today}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		sent++;
		const names = tomorrow.map((i) => i.name);
		const tip = recipes.find((r) => r.uses.some((u) => names.includes(u)));
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'orga',
				title: '🥛 Läuft morgen ab',
				body:
					(names.length > 3
						? `${names.slice(0, 3).join(', ')} und ${names.length - 3} mehr`
						: names.join(', ')) + (tip ? ` – passt zu ${tip.icon} ${tip.name}` : ''),
				url: '/app/shopping/vorrat',
				tag: 'pantry'
			}
		);
	}
	return sent;
}
