/**
 * Supermarkt-Angebote für eine Familie: zwischengespeichert pro Postleitzahl
 * und Suchbegriff (6 Stunden), nachgeladen im Hintergrund – die Einkaufsliste
 * wartet nie auf marktguru. Sind neue Angebote da, lädt sie sich selbst neu.
 */
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { families, type Family } from '../db/schema.js';
import { publish } from '../events.js';
import { FormError } from '../validation.js';
import { OfferError, searchMarktguru, type Offer } from './marktguru.js';
import { searchTerm } from '#lib/shopping/offers.js';

export { OfferError, type Offer } from './marktguru.js';

const TTL = 6 * 60 * 60 * 1000;
/** Nach einem Fehler nicht gleich wieder fragen */
const ERROR_TTL = 30 * 60 * 1000;
const MAX_ENTRIES = 2000;
/** Höflich bleiben: eine Anfrage nach der anderen, mit Pause */
const GAP_MS = 400;
/** Höchstens so viele Begriffe je Hintergrundlauf */
const MAX_TERMS = 40;

type Entry = { at: number; offers: Offer[]; error: string | null };
const cache = new Map<string, Entry>();
const pending = new Set<string>();
let queue: Promise<unknown> = Promise.resolve();

const key = (zip: string, term: string) => `${zip}|${term}`;

function fresh(entry: Entry | undefined) {
	if (!entry) return false;
	return Date.now() - entry.at < (entry.error ? ERROR_TTL : TTL);
}

function remember(zip: string, term: string, entry: Entry) {
	cache.delete(key(zip, term));
	cache.set(key(zip, term), entry);
	while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
}

/** Eine Anfrage in die Warteschlange (nacheinander, mit Pause) */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
	const run = queue.then(job, job);
	queue = run.then(
		() => new Promise((r) => setTimeout(r, GAP_MS)),
		() => new Promise((r) => setTimeout(r, GAP_MS))
	);
	return run;
}

async function fetchTerm(zip: string, term: string): Promise<Entry> {
	try {
		const offers = await enqueue(() => searchMarktguru(term, zip));
		const entry = { at: Date.now(), offers, error: null };
		remember(zip, term, entry);
		return entry;
	} catch (e) {
		const message = e instanceof OfferError ? e.message : 'Angebote gerade nicht abrufbar.';
		if (!(e instanceof OfferError)) console.warn('[angebote]', e);
		const entry = { at: Date.now(), offers: [], error: message };
		remember(zip, term, entry);
		return entry;
	}
}

export type OffersFamily = Pick<Family, 'id' | 'offersZip' | 'offersRetailers'>;

/**
 * Angebote zu den Artikeln: was im Zwischenspeicher liegt, sofort; der Rest
 * wird im Hintergrund geholt, danach lädt die Liste neu (Thema „shopping“).
 * `aliases`: andere Namen je Artikel – auch danach wird gesucht, die Treffer kommen dazu.
 */
export function offersForItems(
	family: OffersFamily,
	names: string[],
	aliases: Map<string, string[]> = new Map()
) {
	const zip = family.offersZip;
	const byName = new Map<string, Offer[]>();
	if (!zip) return { byName, loading: false };
	const missing: string[] = [];
	let waiting = false;
	for (const name of names) {
		const terms = [
			...new Set(
				[name, ...(aliases.get(name) ?? [])].map(searchTerm).filter((t): t is string => !!t)
			)
		];
		const found: Offer[] = [];
		let any = false;
		for (const term of terms) {
			const entry = cache.get(key(zip, term));
			if (entry) {
				any = true;
				for (const o of entry.offers) if (!found.some((f) => f.id === o.id)) found.push(o);
			}
			if (pending.has(key(zip, term))) waiting = true;
			else if (!fresh(entry)) missing.push(term);
		}
		if (any) byName.set(name, found);
	}
	const todo = [...new Set(missing)].slice(0, MAX_TERMS);
	if (todo.length) {
		for (const t of todo) pending.add(key(zip, t));
		void (async () => {
			let changed = false;
			for (const t of todo) {
				const entry = await fetchTerm(zip, t);
				pending.delete(key(zip, t));
				if (entry.offers.length) changed = true;
			}
			if (changed) publish(family.id, 'shopping');
		})();
	}
	return { byName, loading: todo.length > 0 || waiting };
}

/** Direkte Suche auf der Angebotsseite (wartet auf marktguru, nutzt aber den Zwischenspeicher) */
export async function searchOffers(family: OffersFamily, query: string) {
	const zip = family.offersZip;
	if (!zip) throw new FormError('Bitte zuerst die Postleitzahl eintragen.');
	const term = query.trim().toLocaleLowerCase('de-DE').replace(/\s+/g, ' ').slice(0, 60);
	if (term.length < 2) return { offers: [], error: null };
	const hit = cache.get(key(zip, term));
	const entry = fresh(hit) && hit ? hit : await fetchTerm(zip, term);
	return { offers: entry.offers, error: entry.error };
}

/** Märkte, die in den zwischengespeicherten Angeboten dieser Postleitzahl vorkommen */
export function knownRetailers(zip: string | null) {
	const seen = new Map<string, string>();
	if (!zip) return [];
	for (const [k, entry] of cache) {
		if (!k.startsWith(`${zip}|`)) continue;
		for (const o of entry.offers) seen.set(o.retailerKey, o.retailer);
	}
	return [...seen.entries()]
		.map(([key, name]) => ({ key, name }))
		.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

export async function saveOfferSettings(familyId: string, zip: string, retailers: string[]) {
	const clean = zip.trim();
	if (clean && !/^\d{5}$/.test(clean)) {
		throw new FormError('Bitte eine fünfstellige Postleitzahl eingeben.', 'zip');
	}
	const keys = [...new Set(retailers.filter((r) => /^[a-z0-9-]{1,40}$/.test(r)))].slice(0, 40);
	await db
		.update(families)
		.set({ offersZip: clean || null, offersRetailers: keys })
		.where(eq(families.id, familyId));
	publish(familyId, 'shopping');
}

/** Ein Angebot aus dem Zwischenspeicher (nur was FamHub selbst geholt hat, kommt auf die Liste) */
export function cachedOffer(zip: string | null, id: string): { offer: Offer; term: string } | null {
	if (!zip) return null;
	for (const [k, entry] of cache) {
		if (!k.startsWith(`${zip}|`)) continue;
		const offer = entry.offers.find((o) => o.id === id);
		if (offer) return { offer, term: k.slice(zip.length + 1) };
	}
	return null;
}

export async function offerSettings(familyId: string): Promise<OffersFamily> {
	const [row] = await db
		.select({
			id: families.id,
			offersZip: families.offersZip,
			offersRetailers: families.offersRetailers
		})
		.from(families)
		.where(eq(families.id, familyId));
	if (!row) throw new FormError('Familie nicht gefunden.');
	return row;
}

/** Nur für Tests */
export function clearOfferCache() {
	cache.clear();
	pending.clear();
}

/**
 * Wie offersForItems, wartet aber kurz (höchstens `waitMs`), bis fehlende Angebote geholt sind –
 * für Essensvorschläge, die einmal auf Knopfdruck entstehen.
 */
export async function offersForItemsSoon(
	family: OffersFamily,
	names: string[],
	aliases: Map<string, string[]> = new Map(),
	waitMs = 6000
) {
	const deadline = Date.now() + waitMs;
	let result = offersForItems(family, names, aliases);
	while (result.loading && Date.now() < deadline) {
		await new Promise((r) => setTimeout(r, 250));
		result = offersForItems(family, names, aliases);
	}
	return result;
}
