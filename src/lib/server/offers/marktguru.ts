/**
 * marktguru: Prospektangebote der Supermärkte rund um eine Postleitzahl.
 *
 * Es gibt keine offizielle API. Die Webseite lädt ihre Angebote von
 * api.marktguru.de und liest die nötigen Schlüssel aus einem JSON-Block der
 * Startseite – genau so macht es FamHub auch: Schlüssel frisch von der
 * Startseite holen (nicht im Code hinterlegen), höflich wenige Anfragen
 * stellen und Ergebnisse lange zwischenspeichern.
 */
import { MARKTGURU_API_URL, MARKTGURU_WEB_URL } from '$app/env/private';
import type { OfferLike } from '#lib/shopping/offers.js';
import { networkReason } from '../recipes/errors.js';

export class OfferError extends Error {}

export type Offer = OfferLike;

type Keys = { apiKey: string; clientKey: string };

const USER_AGENT = 'FamHub/1.0 (Familien-Dashboard, privat; github.com/kluth/famhub)';
const TIMEOUT = 10_000;

let keys: Keys | null = null;
let keysAt = 0;
/** Schlüssel ändern sich selten; trotzdem einmal am Tag neu holen */
const KEY_TTL = 24 * 60 * 60 * 1000;

function unreachable(e: unknown): never {
	const reason = networkReason(e);
	console.warn('[angebote] marktguru nicht erreichbar:', reason, e);
	throw new OfferError(`marktguru ist nicht erreichbar (${reason}).`);
}

/** Schlüssel aus der Startseite lesen: JSON-Block mit `config.apiKey` und `config.clientKey`. */
export function extractKeys(html: string): Keys | null {
	const blocks = html.matchAll(
		/<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi
	);
	for (const [, body] of blocks) {
		try {
			const data = JSON.parse(body) as { config?: { apiKey?: unknown; clientKey?: unknown } };
			const { apiKey, clientKey } = data.config ?? {};
			if (typeof apiKey === 'string' && typeof clientKey === 'string' && apiKey && clientKey) {
				return { apiKey, clientKey };
			}
		} catch {
			// kein JSON – nächster Block
		}
	}
	const apiKey = /"apiKey"\s*:\s*"([^"]+)"/.exec(html)?.[1];
	const clientKey = /"clientKey"\s*:\s*"([^"]+)"/.exec(html)?.[1];
	return apiKey && clientKey ? { apiKey, clientKey } : null;
}

async function loadKeys(force = false): Promise<Keys> {
	if (keys && !force && Date.now() - keysAt < KEY_TTL) return keys;
	let res: Response;
	try {
		res = await fetch(`${MARKTGURU_WEB_URL}/`, {
			headers: { accept: 'text/html', 'user-agent': USER_AGENT },
			signal: AbortSignal.timeout(TIMEOUT)
		});
	} catch (e) {
		unreachable(e);
	}
	if (!res.ok) throw new OfferError(`marktguru antwortet mit ${res.status}.`);
	const found = extractKeys((await res.text()).slice(0, 3_000_000));
	if (!found)
		throw new OfferError('marktguru hat seine Seite umgebaut – Angebote gehen gerade nicht.');
	keys = found;
	keysAt = Date.now();
	return found;
}

/** Nur für Tests: gemerkte Schlüssel vergessen */
export function resetKeys() {
	keys = null;
	keysAt = 0;
}

function cents(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 100_000
		? Math.round(value * 100)
		: null;
}

function text(value: unknown, max = 160): string | null {
	if (typeof value !== 'string') return null;
	const t = value.replace(/\s+/g, ' ').trim();
	return t ? t.slice(0, max) : null;
}

function isoDate(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const d = new Date(value);
	return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});

/** Ein Angebot aus der API-Antwort in unsere Form bringen; Unbrauchbares wird verworfen. */
export function mapOffer(rawOffer: unknown): Offer | null {
	const o = obj(rawOffer);
	const id = typeof o.id === 'number' || typeof o.id === 'string' ? String(o.id) : '';
	if (!/^\d{1,15}$/.test(id)) return null;
	const product = obj(o.product);
	const name = text(product.name, 100);
	const price = cents(o.price);
	const advertiser = obj(Array.isArray(o.advertisers) ? o.advertisers[0] : null);
	const retailer = text(advertiser.name, 40);
	const retailerKey = text(advertiser.uniqueName, 40)?.toLowerCase() ?? null;
	if (!name || price === null || !retailer || !retailerKey) return null;

	const unit = obj(o.unit);
	const unitName = text(unit.shortName, 10);
	const ref = typeof o.referencePrice === 'number' ? o.referencePrice : null;
	const volume = typeof o.volume === 'number' && o.volume > 0 ? o.volume : null;
	const quantity = typeof o.quantity === 'number' && o.quantity > 1 ? o.quantity : null;
	const size =
		volume && unitName ? `${quantity ? `${quantity} × ` : ''}${volume} ${unitName}` : null;
	// Gesamtmenge zum Umrechnen („6 × 1,5 l“ → „9 l“)
	const pack =
		volume && unitName ? `${Math.round(volume * (quantity ?? 1) * 1000) / 1000} ${unitName}` : null;
	const basePrice =
		ref && unitName && ref > 0 && ref < 10_000
			? `1 ${baseUnit(unitName)} = ${euro.format(ref)}`
			: null;

	const validity = obj(Array.isArray(o.validityDates) ? o.validityDates[0] : null);
	const images = obj(o.images);
	const category = obj(Array.isArray(o.categories) ? o.categories[0] : null);
	const oldPrice = cents(o.oldPrice);

	return {
		id,
		name,
		brand: text(obj(o.brand).name, 60),
		retailer,
		retailerKey,
		price,
		oldPrice: oldPrice !== null && oldPrice > price ? oldPrice : null,
		basePrice,
		size,
		pack,
		description: text(o.description, 200) ?? text(product.description, 200),
		category: text(category.name, 60),
		validFrom: isoDate(validity.from),
		validTo: isoDate(validity.to),
		image:
			typeof images.count === 'number' && images.count > 0
				? `https://mg2de.b-cdn.net/api/v1/offers/${id}/images/default/0/small.jpg`
				: null,
		url: `https://www.marktguru.de/offers/${id}`
	};
}

/** Grundpreise nennt marktguru je kg/l, die Packung oft in g/ml. */
function baseUnit(unit: string) {
	const u = unit.toLowerCase();
	if (u === 'g') return 'kg';
	if (u === 'ml') return 'l';
	if (u === 'cl') return 'l';
	return unit;
}

async function request(path: string, retry = true): Promise<unknown> {
	const k = await loadKeys(!retry);
	let res: Response;
	try {
		res = await fetch(`${MARKTGURU_API_URL}${path}`, {
			headers: {
				accept: 'application/json',
				'user-agent': USER_AGENT,
				'x-apikey': k.apiKey,
				'x-clientkey': k.clientKey
			},
			signal: AbortSignal.timeout(TIMEOUT)
		});
	} catch (e) {
		unreachable(e);
	}
	// Schlüssel abgelaufen: einmal frisch von der Startseite holen
	if ((res.status === 401 || res.status === 403) && retry) return request(path, false);
	if (!res.ok) throw new OfferError(`marktguru antwortet mit ${res.status}.`);
	return res.json().catch(() => ({}));
}

/** Angebote zu einem Suchbegriff rund um eine Postleitzahl. */
export async function searchMarktguru(term: string, zip: string, limit = 60): Promise<Offer[]> {
	const params = new URLSearchParams({
		as: 'web',
		q: term,
		zipCode: zip,
		limit: String(limit),
		offset: '0'
	});
	const data = obj(await request(`/offers/search?${params}`));
	const results = Array.isArray(data.results) ? data.results : [];
	const seen = new Set<string>();
	const out: Offer[] = [];
	for (const r of results) {
		const offer = mapOffer(r);
		if (!offer || seen.has(offer.id)) continue;
		seen.add(offer.id);
		out.push(offer);
	}
	return out;
}
