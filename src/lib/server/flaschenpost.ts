/**
 * Flaschenpost (inoffiziell, nur lesend): Liefergebiet und Lieferbedingungen zur Postleitzahl,
 * passende Artikel aus dem Shop-Katalog zur Einkaufsliste und die gemerkte Wahl je Artikel.
 *
 * Der Katalog ist ohne Konto abrufbar. Warenkorb und Bestellung liegen hinter einem Login mit
 * Cloudflare Turnstile und einem Gateway-Schlüssel des Shops – die umgeht FamHub nicht.
 * Bestellt wird im Shop oder in der Flaschenpost-App; FamHub liefert den Bestellzettel.
 *
 * Höflich zum Shop: eine Anfrage zur Zeit mit kurzer Pause, Katalog sechs Stunden im Speicher,
 * je Artikel höchstens drei Unterkategorien.
 */
import { and, eq, inArray } from 'drizzle-orm';
import { FLASCHENPOST_URL } from '$app/env/private';
import { db } from './db/index.js';
import { families, flaschenpostProducts } from './db/schema.js';
import { FormError } from './validation.js';
import { itemKey } from '#lib/shopping/parse.js';
import {
	FP_OPTIONS,
	isZip,
	matchScore,
	parseCategories,
	parseProducts,
	parseTerms,
	subcategoriesFor,
	type FpCategory,
	type FpProduct,
	type FpTerms
} from '#lib/flaschenpost.js';

const USER_AGENT = 'FamHub/1.0 (Familien-Dashboard, privat; github.com/kluth/famhub)';
const PAUSE_MS = 300;
const CATALOG_TTL = 6 * 60 * 60 * 1000;
const TERMS_TTL = 24 * 60 * 60 * 1000;
const MAX_CACHE = 300;
/** Höchstens so viele Listeneinträge auf einmal */
export const FP_MAX_ITEMS = 40;

type Entry<T> = { at: number; value: T };
const termsCache = new Map<string, Entry<FpTerms | null>>();
const categoryCache = new Map<number, Entry<FpCategory[]>>();
const productCache = new Map<string, Entry<FpProduct[]>>();

function fresh<K, T>(cache: Map<K, Entry<T>>, key: K, ttl: number): T | undefined {
	const hit = cache.get(key);
	return hit && Date.now() - hit.at < ttl ? hit.value : undefined;
}
function remember<K, T>(cache: Map<K, Entry<T>>, key: K, value: T) {
	if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value as K);
	cache.set(key, { at: Date.now(), value });
}

/** Eine Anfrage nach der anderen, mit Pause dazwischen */
let queue: Promise<unknown> = Promise.resolve();
let last = 0;
function polite<T>(run: () => Promise<T>): Promise<T> {
	const next = queue.then(async () => {
		const wait = last + PAUSE_MS - Date.now();
		if (wait > 0) await new Promise((r) => setTimeout(r, wait));
		try {
			return await run();
		} finally {
			last = Date.now();
		}
	});
	queue = next.catch(() => {});
	return next;
}

class ShopError extends Error {
	constructor(readonly status: number) {
		super(`Flaschenpost: ${status}`);
	}
}

function getJson(path: string): Promise<unknown> {
	return polite(async () => {
		const res = await fetch(`${FLASCHENPOST_URL}${path}`, {
			headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
			signal: AbortSignal.timeout(20_000)
		});
		if (!res.ok) throw new ShopError(res.status);
		const type = res.headers.get('content-type') ?? '';
		if (!type.includes('json')) throw new ShopError(502);
		return (await res.json()) as unknown;
	});
}

const unreachable = () => new FormError('Flaschenpost ist gerade nicht erreichbar.');

/** Lieferbedingungen; `null`, wenn Flaschenpost die Postleitzahl nicht beliefert */
export async function flaschenpostTerms(zip: string): Promise<FpTerms | null> {
	if (!isZip(zip)) return null;
	const cached = fresh(termsCache, zip, TERMS_TTL);
	if (cached !== undefined) return cached;
	let terms: FpTerms | null;
	try {
		terms = parseTerms(zip, await getJson(`/api/zipcode/${zip}`));
	} catch (e) {
		// Unbekannte Postleitzahlen beantwortet der Shop mit einer Fehlerseite
		if (e instanceof ShopError && (e.status === 404 || e.status === 500 || e.status === 502)) {
			terms = null;
		} else {
			throw unreachable();
		}
	}
	remember(termsCache, zip, terms);
	return terms;
}

async function categories(warehouse: number): Promise<FpCategory[]> {
	const cached = fresh(categoryCache, warehouse, CATALOG_TTL);
	if (cached) return cached;
	const list = parseCategories(
		await getJson(`/php-product-api/v1/category/warehouse/${warehouse}`)
	);
	remember(categoryCache, warehouse, list);
	return list;
}

async function subcategory(warehouse: number, id: string): Promise<FpProduct[]> {
	const key = `${warehouse}:${id}`;
	const cached = fresh(productCache, key, CATALOG_TTL);
	if (cached) return cached;
	const list = parseProducts(
		await getJson(
			`/php-product-api/v1/products/prv/warehouse/${warehouse}?subcategory_id=${encodeURIComponent(id)}`
		)
	);
	remember(productCache, key, list);
	return list;
}

/** Aktuelle Preise der gemerkten Artikel (nach Artikelnummer, nicht zwischengespeichert) */
async function byKeys(warehouse: number, keys: string[]): Promise<FpProduct[]> {
	const out: FpProduct[] = [];
	const clean = [...new Set(keys.filter((k) => /^\d{1,10}$/.test(k)))];
	for (let i = 0; i < clean.length; i += 20) {
		const ids = clean.slice(i, i + 20).join(',');
		out.push(
			...parseProducts(
				await getJson(`/php-product-api/v1/products/pdp/warehouse/${warehouse}?ids=${ids}`)
			)
		);
	}
	return out;
}

export type FpMatch = {
	itemId: string;
	/** Vorausgewählt: zuletzt gewähltes Gebinde, sonst ein sicherer Treffer */
	chosen: string | null;
	options: FpProduct[];
	/** Kein Bereich im Katalog passt zum Namen */
	unknown: boolean;
};

/** Passende Flaschenpost-Artikel zu den offenen Listeneinträgen */
export async function flaschenpostMatches(
	familyId: string,
	terms: FpTerms,
	items: { id: string; name: string }[]
): Promise<FpMatch[]> {
	const list = items.slice(0, FP_MAX_ITEMS);
	const keys = [...new Set(list.map((i) => itemKey(i.name)))];
	try {
		const known = keys.length
			? await db
					.select()
					.from(flaschenpostProducts)
					.where(
						and(
							eq(flaschenpostProducts.familyId, familyId),
							inArray(flaschenpostProducts.key, keys)
						)
					)
			: [];
		const byKey = new Map(known.map((k) => [k.key, k]));
		const ownProducts = known.length
			? await byKeys(
					terms.warehouseId,
					known.map((k) => k.productKey)
				)
			: [];
		const cats = await categories(terms.warehouseId);
		const out: FpMatch[] = [];
		for (const item of list) {
			const mapped = byKey.get(itemKey(item.name));
			const own = mapped ? ownProducts.find((p) => p.sku === mapped.sku) : undefined;
			const subs = subcategoriesFor(item.name, cats);
			const found: FpProduct[] = [];
			for (const id of subs) found.push(...(await subcategory(terms.warehouseId, id)));
			const scored = found
				.map((p) => ({ p, score: matchScore(item.name, p) }))
				// Nur ein Kategoriewort („Wasser“)? Dann passt der ganze Bereich
				.map((s) => ({ ...s, score: s.score || (subs.length ? 0.2 : 0) }))
				.filter((s) => s.score > 0)
				.sort((a, b) => b.score - a.score);
			const seen = new Set<string>(own ? [own.sku] : []);
			const options: FpProduct[] = own ? [own] : [];
			for (const { p } of scored) {
				if (options.length >= FP_OPTIONS) break;
				if (seen.has(p.sku)) continue;
				seen.add(p.sku);
				options.push(p);
			}
			const best = scored[0];
			const sure = best && best.score >= 0.5 && best.p.available ? best.p.sku : null;
			out.push({
				itemId: item.id,
				chosen: own?.sku ?? sure,
				options,
				unknown: !own && subs.length === 0
			});
		}
		return out;
	} catch (e) {
		if (e instanceof FormError) throw e;
		throw unreachable();
	}
}

/** Gewählte Gebinde merken, damit sie beim nächsten Mal vorausgewählt sind */
export async function rememberFlaschenpost(
	familyId: string,
	picks: {
		name: string;
		product: Pick<FpProduct, 'key' | 'sku' | 'name' | 'packaging' | 'priceCents'>;
	}[]
) {
	for (const { name, product } of picks) {
		const values = {
			productKey: product.key,
			sku: product.sku,
			name: product.name,
			packaging: product.packaging,
			priceCents: product.priceCents,
			updatedAt: new Date()
		};
		await db
			.insert(flaschenpostProducts)
			.values({ familyId, key: itemKey(name), ...values })
			.onConflictDoUpdate({
				target: [flaschenpostProducts.familyId, flaschenpostProducts.key],
				set: values
			});
	}
}

/** Gemerkte Wahl zu einem Artikel vergessen */
export async function forgetFlaschenpost(familyId: string, name: string) {
	await db
		.delete(flaschenpostProducts)
		.where(
			and(eq(flaschenpostProducts.familyId, familyId), eq(flaschenpostProducts.key, itemKey(name)))
		);
}

/** Postleitzahl für Flaschenpost setzen (ohne sie gilt die der Angebote) */
export async function setFamilyZip(familyId: string, zip: string): Promise<FpTerms> {
	const clean = zip.trim();
	if (!isZip(clean)) throw new FormError('Bitte eine fünfstellige Postleitzahl eingeben.', 'zip');
	const terms = await flaschenpostTerms(clean);
	if (!terms)
		throw new FormError('Flaschenpost liefert leider nicht an diese Postleitzahl.', 'zip');
	await db.update(families).set({ flaschenpostZip: clean }).where(eq(families.id, familyId));
	return terms;
}
