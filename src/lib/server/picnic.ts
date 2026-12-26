/**
 * Picnic (inoffizielle Schnittstelle über die Bibliothek „picnic-api“): Konto verbinden,
 * Produkte zur Einkaufsliste suchen, den Warenkorb füllen und das nächste Lieferfenster
 * zeigen. Bestellt und bezahlt wird weiterhin in der Picnic-App.
 *
 * Gespeichert wird nur der Sitzungsschlüssel (verschlüsselt), nie das Passwort.
 */
import PicnicClient from 'picnic-api';
import { and, eq, inArray } from 'drizzle-orm';
import { PICNIC_API_URL } from '$app/env/private';
import { db } from './db/index.js';
import { picnicAccounts, picnicProducts, type PicnicAccount } from './db/schema.js';
import { decryptToken, encryptToken } from './google/crypto.js';
import { FormError } from './validation.js';
import { RateLimiter } from './rate-limit.js';
import { publish } from './events.js';
import { itemKey } from '#lib/shopping/parse.js';
import { searchQueries } from '#lib/shopping/aliases.js';
import { aliasesFor } from './shopping-aliases.js';
import { MAX_PICNIC_COUNT, isPicnicCountry, type PicnicCountry } from '#lib/picnic.js';

export type PicnicProduct = {
	id: string;
	name: string;
	brand: string | null;
	unitQuantity: string | null;
	priceCents: number | null;
};

/** Was die Seiten über die Verbindung wissen dürfen (ohne Schlüssel) */
export type PicnicStatus = {
	email: string;
	country: string;
	pending2fa: boolean;
	customerName: string | null;
	lastError: string | null;
};

/** Höchstens so viele Treffer je Artikel zur Auswahl */
export const PICNIC_OPTIONS = 5;
/** Höchstens so viele Artikel auf einmal suchen / übertragen */
export const PICNIC_MAX_ITEMS = 60;

const SEARCH_TTL = 30 * 60 * 1000;
const DELIVERY_TTL = 15 * 60 * 1000;
const MAX_CACHE = 1000;
const SEARCH_CONCURRENCY = 3;

const loginLimiter = new RateLimiter(5, 15 * 60 * 1000);

const searchCache = new Map<string, { at: number; products: PicnicProduct[] }>();
type DeliveryWindow = { start: string; end: string };
const deliveryCache = new Map<string, { at: number; window: DeliveryWindow | null }>();
const deliveryPending = new Map<string, Promise<DeliveryWindow | null>>();

function client(country: string, authKey?: string) {
	return new PicnicClient({
		countryCode: isPicnicCountry(country) ? country : 'DE',
		timeout: 15_000,
		...(authKey ? { authKey } : {}),
		...(PICNIC_API_URL ? { url: PICNIC_API_URL } : {})
	});
}

function status(e: unknown): number | null {
	return PicnicClient.isPicnicApiError(e) ? e.status : null;
}

/** Verständliche Meldung statt technischer Fehler */
function explain(e: unknown, fallback: string): string {
	const code = status(e);
	if (code === 401 || code === 403) return 'Picnic hat die Anmeldung abgelehnt.';
	if (code === 429) return 'Picnic bremst gerade – bitte in ein paar Minuten noch einmal.';
	if (code !== null && code >= 500)
		return 'Picnic antwortet gerade nicht. Bitte später noch einmal.';
	return fallback;
}

export async function getPicnicAccount(familyId: string): Promise<PicnicAccount | null> {
	const [row] = await db.select().from(picnicAccounts).where(eq(picnicAccounts.familyId, familyId));
	return row ?? null;
}

export function picnicStatus(account: PicnicAccount | null): PicnicStatus | null {
	if (!account) return null;
	const { email, country, pending2fa, customerName, lastError } = account;
	return { email, country, pending2fa, customerName, lastError };
}

async function customerName(api: PicnicClient): Promise<string | null> {
	try {
		const user = await api.user.getUser();
		return [user.firstname, user.lastname].filter(Boolean).join(' ') || null;
	} catch {
		return null;
	}
}

/**
 * Mit E-Mail und Passwort anmelden. Verlangt Picnic einen SMS-Code, wird er gleich
 * angefordert und die Verbindung wartet auf `verifyPicnic`.
 */
export async function connectPicnic(opts: {
	familyId: string;
	email: string;
	password: string;
	country: string;
}): Promise<{ needsCode: boolean }> {
	const email = opts.email.trim();
	if (!email || !opts.password) throw new FormError('Bitte E-Mail und Passwort angeben.');
	if (email.length > 200 || opts.password.length > 200) throw new FormError('Zu lang.');
	const country: PicnicCountry = isPicnicCountry(opts.country) ? opts.country : 'DE';
	if (!loginLimiter.consume(opts.familyId)) {
		throw new FormError('Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
	}
	const api = client(country);
	let login;
	try {
		login = await api.auth.login(email, opts.password);
	} catch (e) {
		const code = status(e);
		throw new FormError(
			code === 401 || code === 400 || code === 403
				? 'E-Mail oder Passwort stimmt nicht.'
				: explain(e, 'Anmeldung bei Picnic hat nicht geklappt.')
		);
	}
	const needsCode = !!login.secondFactorAuthenticationRequired;
	if (needsCode) {
		try {
			await api.auth.generate2FACode('SMS');
		} catch (e) {
			throw new FormError(explain(e, 'Picnic konnte keinen SMS-Code schicken.'));
		}
	}
	loginLimiter.refund(opts.familyId);
	const values = {
		email,
		country,
		authKey: await encryptToken(login.authKey),
		pending2fa: needsCode,
		customerName: needsCode ? null : await customerName(api),
		lastError: null,
		connectedAt: new Date()
	};
	await db
		.insert(picnicAccounts)
		.values({ familyId: opts.familyId, ...values })
		.onConflictDoUpdate({ target: picnicAccounts.familyId, set: values });
	deliveryCache.delete(opts.familyId);
	publish(opts.familyId, 'shopping');
	return { needsCode };
}

async function sessionFor(account: PicnicAccount) {
	return client(account.country, await decryptToken(account.authKey));
}

export async function resendPicnicCode(familyId: string) {
	const account = await getPicnicAccount(familyId);
	if (!account?.pending2fa) throw new FormError('Es wartet kein SMS-Code.');
	if (!loginLimiter.consume(familyId)) {
		throw new FormError('Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
	}
	try {
		await (await sessionFor(account)).auth.generate2FACode('SMS');
	} catch (e) {
		throw new FormError(explain(e, 'Picnic konnte keinen SMS-Code schicken.'));
	}
}

export async function verifyPicnic(familyId: string, code: string) {
	const otp = code.replace(/\s/g, '');
	if (!/^\d{4,8}$/.test(otp)) throw new FormError('Bitte den Code aus der SMS eingeben.', 'code');
	const account = await getPicnicAccount(familyId);
	if (!account?.pending2fa) throw new FormError('Es wartet kein SMS-Code.');
	if (!loginLimiter.consume(familyId)) {
		throw new FormError('Zu viele Versuche. Bitte in 15 Minuten noch einmal.');
	}
	const api = await sessionFor(account);
	let authKey: string;
	try {
		({ authKey } = await api.auth.verify2FACode(otp));
	} catch (e) {
		const code = status(e);
		throw new FormError(
			code === 400 || code === 401 || code === 403
				? 'Der Code stimmt nicht.'
				: explain(e, 'Picnic hat den Code nicht angenommen.'),
			'code'
		);
	}
	loginLimiter.refund(familyId);
	await db
		.update(picnicAccounts)
		.set({
			authKey: await encryptToken(authKey),
			pending2fa: false,
			customerName: await customerName(api),
			lastError: null
		})
		.where(eq(picnicAccounts.familyId, familyId));
	deliveryCache.delete(familyId);
	publish(familyId, 'shopping');
}

export async function disconnectPicnic(familyId: string) {
	const account = await getPicnicAccount(familyId);
	if (!account) return;
	try {
		await (await sessionFor(account)).auth.logout();
	} catch {
		// Abmelden bei Picnic ist nett, aber nicht nötig
	}
	await db.delete(picnicAccounts).where(eq(picnicAccounts.familyId, familyId));
	deliveryCache.delete(familyId);
	publish(familyId, 'shopping');
}

/** Eine bereite Verbindung oder ein verständlicher Fehler */
async function readySession(familyId: string) {
	const account = await getPicnicAccount(familyId);
	if (!account) throw new FormError('Picnic ist nicht verbunden.');
	if (account.pending2fa) throw new FormError('Picnic wartet noch auf den SMS-Code.');
	return { account, api: await sessionFor(account) };
}

/** Abgelaufene Anmeldung merken, damit die Seite „neu verbinden“ anbietet */
async function noteFailure(familyId: string, e: unknown): Promise<never> {
	const code = status(e);
	if (code === 401 || code === 403) {
		const message = 'Picnic hat die Anmeldung beendet – bitte neu verbinden.';
		await db
			.update(picnicAccounts)
			.set({ lastError: message })
			.where(eq(picnicAccounts.familyId, familyId));
		throw new FormError(message);
	}
	throw new FormError(explain(e, 'Picnic hat gerade nicht geantwortet.'));
}

function remember<V>(cache: Map<string, V>, key: string, value: V) {
	cache.delete(key);
	cache.set(key, value);
	while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as string);
}

async function search(api: PicnicClient, country: string, query: string): Promise<PicnicProduct[]> {
	const key = `${country}|${query.toLocaleLowerCase('de-DE')}`;
	const hit = searchCache.get(key);
	if (hit && Date.now() - hit.at < SEARCH_TTL) return hit.products;
	const results = await api.catalog.getSearchResults(query);
	const products = (results.products?.sections ?? [])
		.flatMap((s) => s.products)
		.filter((p, i, all) => !p.isUnavailable && all.findIndex((q) => q.id === p.id) === i)
		.slice(0, PICNIC_OPTIONS)
		.map((p) => ({
			id: p.id,
			name: [p.namePrefix, p.name].filter(Boolean).join(' '),
			brand: p.brand,
			unitQuantity: p.unitQuantity || null,
			priceCents: Number.isFinite(p.displayPrice) ? p.displayPrice : null
		}));
	remember(searchCache, key, { at: Date.now(), products });
	return products;
}

export type PicnicMatch = {
	itemId: string;
	/** Vorausgewählt: zuletzt gewähltes Produkt, sonst der beste Treffer */
	chosen: string | null;
	options: PicnicProduct[];
	/** Andere Namen, unter denen gesucht wurde (ohne den Namen selbst) */
	searchedAs: string[];
	error: string | null;
};

/** Passende Picnic-Produkte zu Listeneinträgen (gemerkte Wahl zuerst) */
export async function picnicMatches(
	familyId: string,
	items: { id: string; name: string }[]
): Promise<PicnicMatch[]> {
	const { account, api } = await readySession(familyId);
	const list = items.slice(0, PICNIC_MAX_ITEMS);
	const keys = [...new Set(list.map((i) => itemKey(i.name)))];
	const known = keys.length
		? await db
				.select()
				.from(picnicProducts)
				.where(and(eq(picnicProducts.familyId, familyId), inArray(picnicProducts.key, keys)))
		: [];
	const byKey = new Map(known.map((k) => [k.key, k]));
	const aliases = await aliasesFor(
		familyId,
		list.map((i) => i.name)
	);
	const out: PicnicMatch[] = [];
	let next = 0;
	let authFailed: unknown = null;
	async function worker() {
		while (next < list.length && !authFailed) {
			const index = next++;
			const item = list[index];
			const mapped = byKey.get(itemKey(item.name));
			const own: PicnicProduct | null = mapped
				? {
						id: mapped.productId,
						name: mapped.name,
						brand: null,
						unitQuantity: mapped.unitQuantity,
						priceCents: mapped.priceCents
					}
				: null;
			try {
				// Erst die gespeicherten anderen Namen, dann der Name, dann die Regeln – bis genug da ist
				const stored = aliases.get(itemKey(item.name));
				const queries = searchQueries(
					item.name,
					stored && stored.country === account.country ? stored.terms : null
				);
				const found: PicnicProduct[] = [];
				const used: string[] = [];
				for (const query of queries) {
					used.push(query);
					for (const p of await search(api, account.country, query)) {
						if (!found.some((f) => f.id === p.id)) found.push(p);
					}
					if (found.length >= PICNIC_OPTIONS) break;
				}
				const options = own ? [own, ...found.filter((p) => p.id !== own.id)] : found;
				out[index] = {
					itemId: item.id,
					chosen: options[0]?.id ?? null,
					options: options.slice(0, PICNIC_OPTIONS),
					searchedAs: used.filter((q) => itemKey(q) !== itemKey(item.name)),
					error: null
				};
			} catch (e) {
				const code = status(e);
				if (code === 401 || code === 403) authFailed = e;
				out[index] = {
					itemId: item.id,
					chosen: own?.id ?? null,
					options: own ? [own] : [],
					searchedAs: [],
					error: 'Suche bei Picnic hat nicht geklappt.'
				};
			}
		}
	}
	await Promise.all(Array.from({ length: SEARCH_CONCURRENCY }, worker));
	if (authFailed) await noteFailure(familyId, authFailed);
	return out;
}

/**
 * Ein Produkt, das eine eigene Suche bei Picnic in letzter Zeit geliefert hat (für den
 * Warenkorb: Produktdaten nie aus dem Formular übernehmen).
 */
export function searchedProduct(country: string, productId: string): PicnicProduct | null {
	for (const [key, hit] of searchCache) {
		if (!key.startsWith(`${country}|`) || Date.now() - hit.at >= SEARCH_TTL) continue;
		const product = hit.products.find((p) => p.id === productId);
		if (product) return product;
	}
	return null;
}

export type PicnicPick = {
	name: string;
	count: number;
	product: PicnicProduct;
};

/** Produkte in den Picnic-Warenkorb legen und die Wahl für das nächste Mal merken */
export async function fillPicnicCart(familyId: string, picks: PicnicPick[]) {
	if (!picks.length) throw new FormError('Bitte mindestens einen Artikel auswählen.');
	if (picks.length > PICNIC_MAX_ITEMS) throw new FormError('Zu viele Artikel auf einmal.');
	const { api } = await readySession(familyId);
	const added: string[] = [];
	const failed: string[] = [];
	let cart: { totalCount: number; totalPrice: number } | null = null;
	for (const pick of picks) {
		const count = Math.min(MAX_PICNIC_COUNT, Math.max(1, Math.round(pick.count)));
		try {
			const result = await api.cart.addProductToCart(pick.product.id, count);
			cart = { totalCount: result.totalCount, totalPrice: result.totalPrice };
			added.push(pick.name);
		} catch (e) {
			const code = status(e);
			if (code === 401 || code === 403) await noteFailure(familyId, e);
			failed.push(pick.name);
			continue;
		}
		const values = {
			productId: pick.product.id,
			name: pick.product.name.slice(0, 200),
			unitQuantity: pick.product.unitQuantity?.slice(0, 60) ?? null,
			priceCents: pick.product.priceCents,
			updatedAt: new Date()
		};
		await db
			.insert(picnicProducts)
			.values({ familyId, key: itemKey(pick.name), ...values })
			.onConflictDoUpdate({ target: [picnicProducts.familyId, picnicProducts.key], set: values });
	}
	if (added.length) {
		await db
			.update(picnicAccounts)
			.set({ lastError: null })
			.where(eq(picnicAccounts.familyId, familyId));
	}
	return { added, failed, cart };
}

async function fetchDelivery(familyId: string): Promise<DeliveryWindow | null> {
	const account = await getPicnicAccount(familyId);
	if (!account || account.pending2fa || account.lastError) return null;
	try {
		const api = await sessionFor(account);
		const summaries = await api.delivery.getDeliverySummaries(['CURRENT']);
		const now = Date.now();
		const next = summaries
			.filter((s) => s.status === 'CURRENT' && s.windowStart && s.windowEnd)
			.filter((s) => new Date(s.windowEnd!).getTime() > now)
			.sort((a, b) => a.windowStart!.localeCompare(b.windowStart!))[0];
		return next ? { start: next.windowStart!, end: next.windowEnd! } : null;
	} catch (e) {
		const code = status(e);
		if (code === 401 || code === 403) {
			await db
				.update(picnicAccounts)
				.set({ lastError: 'Picnic hat die Anmeldung beendet – bitte neu verbinden.' })
				.where(eq(picnicAccounts.familyId, familyId));
		}
		return null;
	}
}

/**
 * Das laufende (oder nächste) Lieferfenster – sofort aus dem Zwischenspeicher, damit keine
 * Seite auf Picnic wartet. Ist er alt, wird im Hintergrund nachgefragt; hat sich etwas
 * geändert, laden die Seiten über das Live-Thema „shopping“ neu.
 */
export function picnicDelivery(familyId: string): DeliveryWindow | null {
	const hit = deliveryCache.get(familyId);
	const window = hit && new Date(hit.window?.end ?? 0).getTime() > Date.now() ? hit.window : null;
	if ((!hit || Date.now() - hit.at >= DELIVERY_TTL) && !deliveryPending.has(familyId)) {
		const job = fetchDelivery(familyId)
			.then((next) => {
				remember(deliveryCache, familyId, { at: Date.now(), window: next });
				if (JSON.stringify(next) !== JSON.stringify(hit?.window ?? null)) {
					publish(familyId, 'shopping');
				}
				return next;
			})
			.catch(() => null)
			.finally(() => deliveryPending.delete(familyId));
		deliveryPending.set(familyId, job);
	}
	return window;
}

/** Für Tests: auf die laufende Nachfrage warten */
export async function settlePicnicDelivery(familyId: string) {
	await deliveryPending.get(familyId);
}
