/**
 * Anschaffungen: Komponenten mit je bis zu drei Modellen, Preise von Produktseiten und aus
 * Prospekten (marktguru), Preisalarm, Zweck und Einsparungen per KI oder Faustregel.
 */
import { and, asc, eq, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	acquisitionModels,
	acquisitionParts,
	acquisitions,
	families,
	type Family
} from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { fetchPublicText } from './safe-fetch.js';
import { searchOffers } from './offers/index.js';
import { listContracts } from './contracts.js';
import { saveAppliance } from './money.js';
import { aiAccess, aiJson } from './ai/access.js';
import { aiConfig, searchWithClaude } from './voice/ai.js';
import { todayFor } from './today.js';
import { FormError, raw } from './validation.js';
import { parseAmount } from '#lib/money.js';
import { monthlyCents } from '#lib/contracts.js';
import {
	MAX_ACQUISITIONS,
	MAX_MODELS,
	MAX_PARTS,
	MAX_SAVINGS,
	PRICE_INTERVAL_HOURS,
	PRICE_SEARCH_SYSTEM,
	PURPOSE_SCHEMA,
	PURPOSE_SYSTEM,
	bundleTotal,
	extractPrice,
	offerMatches,
	parsePriceSearch,
	parsePurpose,
	priceAlert,
	priceSearchPrompt,
	purposePrompt,
	pushHistory,
	readHistory,
	readOffers,
	readSavings,
	rulePurposes,
	shopOf,
	type OfferHit,
	type SavingLine
} from '#lib/acquisitions.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HOUR = 60 * 60 * 1000;

type Model = typeof acquisitionModels.$inferSelect;
type Part = typeof acquisitionParts.$inferSelect;
type Acquisition = typeof acquisitions.$inferSelect;
export type FullPart = Part & { models: Model[] };
export type FullAcquisition = Acquisition & { parts: FullPart[] };

const clean = (v: string, max: number) => v.replace(/\s+/g, ' ').trim().slice(0, max);

function euros(form: FormData, name: string, label: string, required = false): number | null {
	const value = raw(form, name).trim();
	if (!value) {
		if (required) throw new FormError(`Bitte ${label} angeben, z. B. 499,00.`, name);
		return null;
	}
	const cents = parseAmount(value);
	if (cents === null || cents < 0 || cents > 100_000_000) {
		throw new FormError(`Bitte ${label} als Betrag angeben, z. B. 499,00.`, name);
	}
	return cents;
}

function urlOf(form: FormData): string | null {
	const value = raw(form, 'url').trim();
	if (!value) return null;
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new FormError('Bitte einen ganzen Link angeben, z. B. https://…', 'url');
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') {
		throw new FormError('Bitte einen Link mit https:// angeben.', 'url');
	}
	return url.href.slice(0, 500);
}

/* ---------- Lesen ---------- */

export async function listAcquisitions(familyId: string): Promise<FullAcquisition[]> {
	const [list, parts, models] = await Promise.all([
		db
			.select()
			.from(acquisitions)
			.where(eq(acquisitions.familyId, familyId))
			.orderBy(asc(acquisitions.createdAt)),
		db
			.select()
			.from(acquisitionParts)
			.where(eq(acquisitionParts.familyId, familyId))
			.orderBy(asc(acquisitionParts.createdAt)),
		db
			.select()
			.from(acquisitionModels)
			.where(eq(acquisitionModels.familyId, familyId))
			.orderBy(asc(acquisitionModels.createdAt))
	]);
	return list.map((a) => ({
		...a,
		savings: readSavings(a.savings),
		parts: parts
			.filter((p) => p.acquisitionId === a.id)
			.map((p) => ({
				...p,
				offers: readOffers(p.offers),
				models: models
					.filter((m) => m.partId === p.id)
					.map((m) => ({ ...m, history: readHistory(m.history), offers: readOffers(m.offers) }))
			}))
	}));
}

async function getAcquisition(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Anschaffung nicht gefunden.');
	const [a] = await db
		.select()
		.from(acquisitions)
		.where(and(eq(acquisitions.id, id), eq(acquisitions.familyId, familyId)));
	if (!a) throw new FormError('Anschaffung nicht gefunden.');
	return a;
}

async function getPart(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Komponente nicht gefunden.');
	const [p] = await db
		.select()
		.from(acquisitionParts)
		.where(and(eq(acquisitionParts.id, id), eq(acquisitionParts.familyId, familyId)));
	if (!p) throw new FormError('Komponente nicht gefunden.');
	return p;
}

async function getModel(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Modell nicht gefunden.');
	const [m] = await db
		.select()
		.from(acquisitionModels)
		.where(and(eq(acquisitionModels.id, id), eq(acquisitionModels.familyId, familyId)));
	if (!m) throw new FormError('Modell nicht gefunden.');
	return m;
}

/* ---------- Anschaffung ---------- */

export async function addAcquisition(familyId: string, form: FormData) {
	const name = clean(raw(form, 'name'), 60);
	if (!name) throw new FormError('Was wollt ihr anschaffen?', 'name');
	const purpose = clean(raw(form, 'purpose'), 300) || null;
	return createAcquisition(familyId, name, purpose);
}

export async function createAcquisition(familyId: string, name: string, purpose: string | null) {
	const count = await db
		.select({ id: acquisitions.id })
		.from(acquisitions)
		.where(eq(acquisitions.familyId, familyId));
	if (count.length >= MAX_ACQUISITIONS) {
		throw new FormError('Es sind schon sehr viele Anschaffungen eingetragen.');
	}
	const [a] = await db
		.insert(acquisitions)
		.values({ familyId, name, purpose })
		.returning({ id: acquisitions.id });
	// Die erste Komponente heißt wie die Anschaffung – für die Waschmaschine reicht das
	await db.insert(acquisitionParts).values({ acquisitionId: a.id, familyId, name });
	publish(familyId, 'money');
	return a.id;
}

export async function updateAcquisition(familyId: string, form: FormData) {
	const a = await getAcquisition(familyId, raw(form, 'id'));
	const name = clean(raw(form, 'name'), 60);
	if (!name) throw new FormError('Bitte einen Namen angeben.', 'name');
	await db
		.update(acquisitions)
		.set({
			name,
			purpose: clean(raw(form, 'purpose'), 300) || null,
			runningMonthlyCents: euros(form, 'running', 'die laufenden Kosten') ?? 0
		})
		.where(eq(acquisitions.id, a.id));
	publish(familyId, 'money');
}

export async function removeAcquisition(familyId: string, id: string) {
	const a = await getAcquisition(familyId, id);
	await db.delete(acquisitions).where(eq(acquisitions.id, a.id));
	publish(familyId, 'money');
}

/** Gekauft: Status, Preis und auf Wunsch jede Komponente in die Geräte-Akte */
export async function markBought(family: Family, form: FormData) {
	const a = await getAcquisition(family.id, raw(form, 'id'));
	const boughtOn = raw(form, 'boughtOn') || todayFor(family);
	if (!DATE.test(boughtOn)) throw new FormError('Bitte ein gültiges Datum.', 'boughtOn');
	const full = (await listAcquisitions(family.id)).find((x) => x.id === a.id);
	const total = full ? bundleTotal(full.parts).cents : 0;
	const boughtCents = euros(form, 'price', 'den Kaufpreis') ?? (total || null);
	if (raw(form, 'toAppliances') === 'on' && full) {
		for (const part of full.parts) {
			const model = part.models.find((m) => m.chosen) ?? part.models[0];
			await saveAppliance(family, null, {
				name: part.name,
				model: model?.name ?? null,
				boughtOn,
				warrantyUntil: null,
				service: model?.shop ?? null,
				note: `Aus den Anschaffungen: ${a.name}`
			}).catch(() => null);
		}
	}
	await db
		.update(acquisitions)
		.set({ status: 'bought', boughtOn, boughtCents })
		.where(eq(acquisitions.id, a.id));
	publish(family.id, 'money');
}

export async function reopenAcquisition(familyId: string, id: string) {
	const a = await getAcquisition(familyId, id);
	await db
		.update(acquisitions)
		.set({ status: 'planning', boughtOn: null, boughtCents: null })
		.where(eq(acquisitions.id, a.id));
	publish(familyId, 'money');
}

/* ---------- Komponenten ---------- */

function quantityOf(form: FormData) {
	const q = Number(raw(form, 'quantity') || '1');
	if (!Number.isInteger(q) || q < 1 || q > 99) {
		throw new FormError('Bitte eine Stückzahl von 1 bis 99.', 'quantity');
	}
	return q;
}

export async function addPart(familyId: string, form: FormData) {
	const a = await getAcquisition(familyId, raw(form, 'acquisitionId'));
	const name = clean(raw(form, 'name'), 60);
	if (!name) throw new FormError('Welche Komponente?', 'name');
	const quantity = quantityOf(form);
	const existing = await db
		.select({ id: acquisitionParts.id })
		.from(acquisitionParts)
		.where(eq(acquisitionParts.acquisitionId, a.id));
	if (existing.length >= MAX_PARTS) throw new FormError('Das Paket ist schon sehr groß.');
	await db.insert(acquisitionParts).values({ acquisitionId: a.id, familyId, name, quantity });
	publish(familyId, 'money');
}

export async function updatePart(familyId: string, form: FormData) {
	const p = await getPart(familyId, raw(form, 'id'));
	const name = clean(raw(form, 'name'), 60);
	if (!name) throw new FormError('Bitte einen Namen angeben.', 'name');
	await db
		.update(acquisitionParts)
		.set({ name, quantity: quantityOf(form) })
		.where(eq(acquisitionParts.id, p.id));
	publish(familyId, 'money');
}

export async function removePart(familyId: string, id: string) {
	const p = await getPart(familyId, id);
	const siblings = await db
		.select({ id: acquisitionParts.id })
		.from(acquisitionParts)
		.where(eq(acquisitionParts.acquisitionId, p.acquisitionId));
	if (siblings.length <= 1) {
		throw new FormError(
			'Die letzte Komponente bleibt – sonst bitte die ganze Anschaffung entfernen.'
		);
	}
	await db.delete(acquisitionParts).where(eq(acquisitionParts.id, p.id));
	publish(familyId, 'money');
}

/* ---------- Modelle ---------- */

export async function addModel(family: Family, form: FormData) {
	const p = await getPart(family.id, raw(form, 'partId'));
	const name = clean(raw(form, 'name'), 80);
	if (!name) throw new FormError('Welches Modell?', 'name');
	const url = urlOf(form);
	const priceCents = euros(form, 'price', 'den Preis');
	const existing = await db
		.select({ id: acquisitionModels.id })
		.from(acquisitionModels)
		.where(eq(acquisitionModels.partId, p.id));
	if (existing.length >= MAX_MODELS) {
		throw new FormError(`Je Komponente höchstens ${MAX_MODELS} Modelle zum Vergleichen.`);
	}
	const today = todayFor(family);
	const [m] = await db
		.insert(acquisitionModels)
		.values({
			partId: p.id,
			familyId: family.id,
			name,
			url,
			priceCents,
			priceSource: priceCents !== null ? 'manual' : null,
			shop: url ? shopOf(url) : null,
			lowestCents: priceCents,
			lowestOn: priceCents !== null ? today : null,
			history: priceCents !== null ? [[today, priceCents]] : []
		})
		.returning();
	publish(family.id, 'money');
	// Gleich einmal prüfen, damit der Preis nicht erst in ein paar Stunden kommt
	if (url || family.offersZip) {
		void checkModel(family, m, p).then(() => publish(family.id, 'money'));
	}
}

export async function updateModel(family: Family, form: FormData) {
	const m = await getModel(family.id, raw(form, 'id'));
	const name = clean(raw(form, 'name'), 80);
	if (!name) throw new FormError('Bitte einen Namen angeben.', 'name');
	const url = urlOf(form);
	const priceCents = euros(form, 'price', 'den Preis');
	const alertBelowCents = euros(form, 'alertBelow', 'die Preisgrenze');
	const today = todayFor(family);
	const manual = priceCents !== null && priceCents !== m.priceCents;
	const lowest = manual && (m.lowestCents === null || priceCents < m.lowestCents);
	await db
		.update(acquisitionModels)
		.set({
			name,
			url,
			alertBelowCents,
			shop: url !== m.url ? (url ? shopOf(url) : null) : m.shop,
			checkError: url !== m.url ? null : m.checkError,
			...(manual
				? {
						priceCents,
						priceSource: 'manual',
						history: pushHistory(readHistory(m.history), today, priceCents),
						...(lowest ? { lowestCents: priceCents, lowestOn: today } : {})
					}
				: {})
		})
		.where(eq(acquisitionModels.id, m.id));
	publish(family.id, 'money');
}

export async function removeModel(familyId: string, id: string) {
	const m = await getModel(familyId, id);
	await db.delete(acquisitionModels).where(eq(acquisitionModels.id, m.id));
	publish(familyId, 'money');
}

/** Für dieses Modell entschieden (noch einmal: wieder offen) – es zählt dann für den Preis */
export async function chooseModel(familyId: string, id: string) {
	const m = await getModel(familyId, id);
	await db
		.update(acquisitionModels)
		.set({ chosen: false })
		.where(eq(acquisitionModels.partId, m.partId));
	if (!m.chosen) {
		await db.update(acquisitionModels).set({ chosen: true }).where(eq(acquisitionModels.id, m.id));
	}
	publish(familyId, 'money');
}

/* ---------- Einsparungen ---------- */

export async function addSaving(familyId: string, form: FormData) {
	const a = await getAcquisition(familyId, raw(form, 'id'));
	const label = clean(raw(form, 'label'), 80);
	if (!label) throw new FormError('Was fällt weg oder wird günstiger?', 'label');
	const monthlyCents = euros(form, 'monthly', 'den Betrag im Monat', true) ?? 0;
	const savings = readSavings(a.savings);
	if (savings.length >= MAX_SAVINGS) throw new FormError('Das sind schon genug Einsparungen.');
	await db
		.update(acquisitions)
		.set({ savings: [...savings, { label, monthlyCents, contractId: null, source: 'manual' }] })
		.where(eq(acquisitions.id, a.id));
	publish(familyId, 'money');
}

export async function removeSaving(familyId: string, form: FormData) {
	const a = await getAcquisition(familyId, raw(form, 'id'));
	const index = Number(raw(form, 'index'));
	const savings = readSavings(a.savings);
	if (!Number.isInteger(index) || index < 0 || index >= savings.length) return;
	await db
		.update(acquisitions)
		.set({ savings: savings.filter((_, i) => i !== index) })
		.where(eq(acquisitions.id, a.id));
	publish(familyId, 'money');
}

/* ---------- Zweck erkennen (KI oder Faustregel) ---------- */

async function contractsForRules(familyId: string) {
	return (await listContracts(familyId))
		.filter((c) => !c.cancelledAt)
		.map((c) => ({ id: c.id, name: c.name, monthlyCents: monthlyCents(c) }));
}

/**
 * Zweck und Einsparungen: mit KI (Verträge der Familie als Kandidaten), sonst Faustregeln.
 * Von Hand eingetragene Einsparungen bleiben, frühere Vorschläge werden ersetzt.
 */
export async function analyzePurpose(family: Family, id: string): Promise<'ai' | 'rule'> {
	const a = (await listAcquisitions(family.id)).find((x) => x.id === id);
	if (!a) throw new FormError('Anschaffung nicht gefunden.');
	const contracts = await contractsForRules(family.id);
	const manual = a.savings.filter((s) => s.source === 'manual');
	const total = bundleTotal(a.parts);
	const access = await aiAccess(family);
	const parsed = access
		? parsePurpose(
				await aiJson(
					access,
					PURPOSE_SYSTEM,
					PURPOSE_SCHEMA,
					purposePrompt({
						name: a.name,
						purpose: a.purpose,
						parts: a.parts.map((p) => ({
							name: p.name,
							quantity: p.quantity,
							models: p.models.map((m) => m.name)
						})),
						priceCents: total.cents || null,
						contracts
					})
				).catch(() => null),
				contracts
			)
		: null;
	const result = parsed ?? {
		...rulePurposes([a.name, a.purpose ?? '', ...a.parts.map((p) => p.name)], contracts),
		runningMonthlyCents: a.runningMonthlyCents,
		note: access
			? 'Die KI hat gerade nicht geantwortet – das sind Faustregeln.'
			: 'Ohne KI erkennt FamHub nur ein paar Fälle (NAS, Router, Drucker). Einsparungen lassen sich unten von Hand eintragen.'
	};
	const merged: SavingLine[] = [
		...manual,
		...result.savings.filter(
			(s) => !manual.some((m) => m.contractId && m.contractId === s.contractId)
		)
	].slice(0, MAX_SAVINGS);
	await db
		.update(acquisitions)
		.set({
			purposes: result.purposes,
			savings: merged,
			runningMonthlyCents: result.runningMonthlyCents,
			aiNote: result.note,
			aiAt: new Date()
		})
		.where(eq(acquisitions.id, a.id));
	publish(family.id, 'money');
	return parsed ? 'ai' : 'rule';
}

/* ---------- Preise prüfen ---------- */

function toHit(o: {
	retailer: string;
	name: string;
	brand: string | null;
	/** Cent */
	price: number;
	oldPrice: number | null;
	validTo: string | null;
	url: string;
}): OfferHit {
	return {
		retailer: o.retailer,
		title: [o.brand, o.name].filter(Boolean).join(' '),
		priceCents: o.price,
		oldPriceCents: o.oldPrice,
		until: o.validTo,
		url: o.url
	};
}

async function offersFor(family: Family, term: string, match: string | null): Promise<OfferHit[]> {
	if (!family.offersZip) return [];
	const found = await searchOffers(family, term).catch(() => null);
	if (!found) return [];
	return found.offers
		.filter(
			(o) => !match || offerMatches(match, `${o.brand ?? ''} ${o.name} ${o.description ?? ''}`)
		)
		.sort((x, y) => x.price - y.price)
		.slice(0, 3)
		.map(toHit);
}

const euro = (cents: number) =>
	(cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

/** Ein Modell prüfen: Produktseite, passende Prospekt-Angebote, Verlauf, Preisalarm */
export async function checkModel(family: Family, m: Model, part: Pick<Part, 'name'>) {
	const today = todayFor(family);
	let pagePrice: number | null = null;
	let checkError: string | null = null;
	if (m.url) {
		try {
			const html = await fetchPublicText(m.url, {
				maxBytes: 4 * 1024 * 1024,
				timeoutMs: 15_000,
				accept: 'text/html,application/xhtml+xml',
				label: 'Die Seite'
			});
			pagePrice = extractPrice(html);
			if (pagePrice === null) {
				checkError = 'Auf der Seite steht kein lesbarer Preis – bitte von Hand eintragen.';
			}
		} catch (e) {
			checkError =
				e instanceof FormError
					? `${e.message} Manche Shops lassen FamHub nicht hinein – dann hilft der Preis von Hand oder die KI-Suche.`
					: 'Die Seite konnte nicht geprüft werden.';
		}
	}
	const offers = await offersFor(family, m.name, m.name);
	const cheapestOffer = offers[0] ?? null;
	// Seite schlägt den alten Handpreis; Angebote zählen, solange sie laufen
	const candidates: { cents: number; source: string; shop: string | null }[] = [];
	if (pagePrice !== null) {
		candidates.push({ cents: pagePrice, source: 'page', shop: m.url ? shopOf(m.url) : null });
	} else if (m.priceCents !== null && (m.priceSource === 'manual' || m.priceSource === 'ai')) {
		candidates.push({ cents: m.priceCents, source: m.priceSource, shop: m.shop });
	}
	if (cheapestOffer) {
		candidates.push({
			cents: cheapestOffer.priceCents,
			source: 'offer',
			shop: cheapestOffer.retailer
		});
	}
	const best = candidates.sort((x, y) => x.cents - y.cents)[0] ?? null;
	const set: Partial<Model> = { checkedAt: new Date(), checkError, offers };
	if (best) {
		set.priceCents = best.cents;
		set.priceSource = best.source;
		set.shop = best.shop;
		set.history = pushHistory(readHistory(m.history), today, best.cents);
		if (m.lowestCents === null || best.cents < m.lowestCents) {
			set.lowestCents = best.cents;
			set.lowestOn = today;
		}
		const alert = priceAlert(m.priceCents, m.lowestCents, best.cents, m.alertBelowCents);
		if (alert) {
			notify(
				{ familyId: family.id, onlyParents: true },
				{
					title: `💶 ${part.name}: ${m.name} für ${euro(best.cents)}`,
					body:
						alert === 'limit'
							? `Unter eurer Grenze von ${euro(m.alertBelowCents ?? 0)}${best.shop ? ` – bei ${best.shop}` : ''}.`
							: `So günstig war es noch nie (bisher ${euro(m.lowestCents ?? 0)})${best.shop ? ` – bei ${best.shop}` : ''}.`,
					url: '/app/anschaffungen',
					tag: `acq-${m.id}`,
					kind: 'orga'
				}
			);
		}
	}
	await db.update(acquisitionModels).set(set).where(eq(acquisitionModels.id, m.id));
}

/** Alle Modelle einer Anschaffung (oder aller offenen) jetzt prüfen */
export async function checkPrices(family: Family, acquisitionId?: string) {
	const list = (await listAcquisitions(family.id)).filter(
		(a) => a.status === 'planning' && (!acquisitionId || a.id === acquisitionId)
	);
	if (acquisitionId && !list.length) throw new FormError('Anschaffung nicht gefunden.');
	for (const a of list) {
		for (const p of a.parts) {
			for (const m of p.models) await checkModel(family, m, p);
			// Prospekt-Angebote zur Komponente allgemein („Waschmaschine“)
			const offers = await offersFor(family, p.name, null);
			await db.update(acquisitionParts).set({ offers }).where(eq(acquisitionParts.id, p.id));
		}
	}
	publish(family.id, 'money');
}

/** Stündlich: Modelle offener Anschaffungen, die länger als PRICE_INTERVAL_HOURS ungeprüft sind */
export async function priceTick(now = new Date()) {
	const due = await db
		.select({ model: acquisitionModels, part: acquisitionParts })
		.from(acquisitionModels)
		.innerJoin(acquisitionParts, eq(acquisitionParts.id, acquisitionModels.partId))
		.innerJoin(acquisitions, eq(acquisitions.id, acquisitionParts.acquisitionId))
		.where(
			and(
				eq(acquisitions.status, 'planning'),
				or(
					isNull(acquisitionModels.checkedAt),
					lt(acquisitionModels.checkedAt, new Date(now.getTime() - PRICE_INTERVAL_HOURS * HOUR))
				)
			)
		)
		.limit(40);
	if (!due.length) return;
	const familyIds = [...new Set(due.map((d) => d.model.familyId))];
	const fams = await db.select().from(families).where(inArray(families.id, familyIds));
	for (const d of due) {
		const family = fams.find((f) => f.id === d.model.familyId);
		if (family) await checkModel(family, d.model, d.part).catch(() => null);
	}
	for (const id of familyIds) publish(id, 'money');
}

/**
 * Einmal die Woche von selbst: die KI sucht Preise für offene Anschaffungen, bei denen ein
 * Modell keinen Preis von der Produktseite hat (Shop sperrt, kein Link). Nur mit Schlüssel.
 */
export async function searchTick(now = new Date()) {
	const rows = await db
		.select({ a: acquisitions, family: families })
		.from(acquisitions)
		.innerJoin(families, eq(families.id, acquisitions.familyId))
		.where(
			and(
				eq(acquisitions.status, 'planning'),
				isNotNull(families.voiceAiKey),
				or(
					isNull(acquisitions.searchedAt),
					lt(acquisitions.searchedAt, new Date(now.getTime() - 7 * 24 * HOUR))
				)
			)
		)
		.limit(10);
	let started = 0;
	for (const { a, family } of rows) {
		if (started >= 2) break;
		const models = await db
			.select({ source: acquisitionModels.priceSource, error: acquisitionModels.checkError })
			.from(acquisitionModels)
			.innerJoin(acquisitionParts, eq(acquisitionParts.id, acquisitionModels.partId))
			.where(eq(acquisitionParts.acquisitionId, a.id));
		if (!models.some((m) => m.source !== 'page' || m.error)) continue;
		await startPriceSearch(family, a.id).catch(() => null);
		started++;
	}
}

/* ---------- KI sucht Preise im Netz ---------- */

/**
 * Die KI sucht mit der Websuche von Anthropic nach aktuellen Preisen (dauert bis zu einer
 * Minute, läuft im Hintergrund). Nur mit eigenem Anthropic-Schlüssel – die Abo-Programme
 * laufen ohne Werkzeuge.
 */
export async function startPriceSearch(family: Family, id: string) {
	const a = (await listAcquisitions(family.id)).find((x) => x.id === id);
	if (!a) throw new FormError('Anschaffung nicht gefunden.');
	const models = a.parts.flatMap((p) =>
		p.models.map((m) => ({ id: m.id, name: m.name, part: p.name }))
	);
	if (!models.length) throw new FormError('Bitte zuerst ein Modell eintragen.');
	const config = await aiConfig(family);
	if (!config) {
		throw new FormError(
			'Im Netz sucht die KI nur mit eigenem Anthropic-Schlüssel (Einstellungen → Verstehen).'
		);
	}
	if (a.searchingAt && a.searchingAt.getTime() > Date.now() - 3 * 60_000) return;
	await db
		.update(acquisitions)
		.set({ searchingAt: new Date(), searchedAt: new Date() })
		.where(eq(acquisitions.id, a.id));
	publish(family.id, 'money');
	void (async () => {
		const today = todayFor(family);
		const text = await searchWithClaude(
			config,
			PRICE_SEARCH_SYSTEM,
			priceSearchPrompt(models)
		).catch(() => null);
		const found = text
			? parsePriceSearch(
					text,
					models.map((m) => m.id)
				)
			: [];
		const rows = a.parts.flatMap((p) => p.models);
		for (const f of found) {
			const m = rows.find((r) => r.id === f.id);
			if (!m) continue;
			await db
				.update(acquisitionModels)
				.set({
					priceCents: f.cents,
					priceSource: 'ai',
					shop: f.shop ?? (f.url ? shopOf(f.url) : m.shop),
					url: m.url ?? f.url,
					history: pushHistory(m.history, today, f.cents),
					...(m.lowestCents === null || f.cents < m.lowestCents
						? { lowestCents: f.cents, lowestOn: today }
						: {})
				})
				.where(eq(acquisitionModels.id, m.id));
		}
		await db
			.update(acquisitions)
			.set({
				searchingAt: null,
				aiNote: found.length
					? `KI-Preissuche: ${found.length} von ${models.length} Modellen gefunden.`
					: 'Die KI hat diesmal keine verlässlichen Preise gefunden.'
			})
			.where(eq(acquisitions.id, a.id));
		publish(family.id, 'money');
	})();
}
