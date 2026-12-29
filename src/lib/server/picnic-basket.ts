/**
 * Picnic rund um die Bestellung (P9): Korb mit Allergie-Hinweisen, Bestellschluss-Erinnerung
 * am Vorabend und Lieferabgleich (abhaken mit Preis, Vorrat, Fehlendes zurück auf die Liste).
 */
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, noticeLog, picnicAccounts, shoppingCatalog, type Family } from './db/schema.js';
import { listFamilyMembers } from './families.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { FormError } from './validation.js';
import * as shopping from './shopping.js';
import { addPantryItem } from './pantry.js';
import { todayFor } from './today.js';
import { addExpense } from './money.js';
import { MAX_EXPENSE_CENTS } from '#lib/money.js';
import {
	lastPicnicDelivery,
	picnicKeysFor,
	readPicnicBasket,
	type PicnicDelivered
} from './picnic.js';
import {
	allergensFrom,
	allergyWarnings,
	cutoffReminderDue,
	euro,
	minimumGap,
	whenText,
	type AllergyPerson,
	type BasketView
} from '#lib/picnic-basket.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Wer in der Familie worauf allergisch ist – aus den Gesundheitshinweisen */
export async function familyAllergies(familyId: string): Promise<AllergyPerson[]> {
	const members = await listFamilyMembers(familyId);
	return members
		.map((m) => ({ name: m.displayName, allergens: allergensFrom(m.healthNotes) }))
		.filter((p) => p.allergens.length);
}

export type BasketLineView = BasketView['lines'][number] & {
	productId: string;
	replacements: { name: string; priceCents: number; warnings: string[] }[];
};

export type BasketWithWarnings = Omit<BasketView, 'lines'> & {
	lines: BasketLineView[];
	gapCents: number;
};

/** Korb samt Hinweisen für Allergien – auch bei Ersatzartikeln */
export async function basketView(familyId: string): Promise<BasketWithWarnings> {
	const [basket, people] = await Promise.all([
		readPicnicBasket(familyId),
		familyAllergies(familyId)
	]);
	const lines = basket.lines.map((l) => ({
		productId: l.productId,
		name: l.name,
		quantity: l.quantity,
		priceCents: l.priceCents,
		unavailable: l.unavailable,
		warnings: allergyWarnings(l.name, people),
		replacements: l.replacements.map((r) => ({ ...r, warnings: allergyWarnings(r.name, people) }))
	}));
	const view = { ...basket, lines };
	return { ...view, gapCents: minimumGap(view) };
}

export type DeliveryCheckLine = PicnicDelivered['lines'][number] & {
	/** So heißt es auf der Einkaufsliste (sonst der Picnic-Name) */
	listName: string;
	warnings: string[];
};

export type DeliveryCheck = Omit<PicnicDelivered, 'lines'> & { lines: DeliveryCheckLine[] };

const checkedKey = (id: string) => `picnic-checked:${id}`;

/** Die letzte Lieferung, falls sie noch nicht abgeglichen ist */
export async function deliveryToCheck(familyId: string): Promise<DeliveryCheck | null> {
	const delivery = await lastPicnicDelivery(familyId);
	if (!delivery || !delivery.lines.length) return null;
	const [done] = await db
		.select({ key: noticeLog.key })
		.from(noticeLog)
		.where(and(eq(noticeLog.familyId, familyId), eq(noticeLog.key, checkedKey(delivery.id))));
	if (done) return null;
	const [people, names] = await Promise.all([
		familyAllergies(familyId),
		listNames(
			familyId,
			delivery.lines.map((l) => l.productId)
		)
	]);
	return {
		...delivery,
		lines: delivery.lines.map((l) => ({
			...l,
			listName: names.get(l.productId) ?? l.name,
			warnings: allergyWarnings(l.name, people)
		}))
	};
}

/** Produkt → Name auf der eigenen Liste (über die gemerkte Picnic-Wahl) */
async function listNames(familyId: string, productIds: string[]) {
	const keys = await picnicKeysFor(familyId, productIds);
	if (!keys.size) return new Map<string, string>();
	const rows = await db
		.select({ key: shoppingCatalog.key, name: shoppingCatalog.name })
		.from(shoppingCatalog)
		.where(
			and(eq(shoppingCatalog.familyId, familyId), inArray(shoppingCatalog.key, [...keys.values()]))
		);
	const byKey = new Map(rows.map((r) => [r.key, r.name]));
	const names = new Map<string, string>();
	for (const [productId, key] of keys) {
		const name = byKey.get(key);
		if (name) names.set(productId, name);
	}
	return names;
}

export type DeliveryVerdict = {
	productId: string;
	missing: boolean;
	/** Haltbar bis (YYYY-MM-DD): kommt in den Vorrat */
	expiresOn: string | null;
};

/**
 * Lieferung abgleichen: Angekommenes bekommt den bezahlten Preis, mit Datum kommt es in den
 * Vorrat; Fehlendes wandert zurück auf die erste Einkaufsliste.
 */
export async function reconcileDelivery(
	family: Family,
	memberId: string,
	deliveryId: string,
	verdicts: DeliveryVerdict[]
) {
	const delivery = await deliveryToCheck(family.id);
	if (!delivery || delivery.id !== deliveryId) {
		throw new FormError('Diese Lieferung ist schon abgeglichen.');
	}
	const today = todayFor(family);
	const lists = await shopping.listLists(family.id);
	const byId = new Map(verdicts.map((v) => [v.productId, v]));
	const missing: string[] = [];
	const stored: string[] = [];
	let refundCents = 0;
	for (const line of delivery.lines) {
		const v = byId.get(line.productId);
		if (v?.missing) {
			refundCents += line.priceCents;
			await shopping.addItem({
				familyId: family.id,
				listId: lists[0].id,
				input: line.quantity > 1 ? `${line.quantity} ${line.listName}` : line.listName,
				memberId
			});
			missing.push(line.listName);
			continue;
		}
		if (line.quantity > 0 && line.priceCents > 0) {
			await shopping.setOwnPrice(
				family.id,
				line.listName,
				Math.round(line.priceCents / line.quantity),
				null
			);
		}
		if (v?.expiresOn && DATE.test(v.expiresOn)) {
			await addPantryItem({
				familyId: family.id,
				name: line.listName,
				quantity: line.quantity > 1 ? String(line.quantity) : '',
				barcode: '',
				expiresOn: v.expiresOn,
				today,
				memberId
			});
			stored.push(line.listName);
		}
	}
	await db
		.insert(noticeLog)
		.values({ familyId: family.id, key: checkedKey(delivery.id) })
		.onConflictDoNothing();
	// Ins Haushaltsbuch: was wirklich kam (Fehlendes erstattet Picnic)
	const paid = delivery.totalCents - refundCents;
	if (paid > 0) {
		await addExpense(family, memberId, {
			day: delivery.windowStart?.slice(0, 10) ?? today,
			amountCents: Math.min(paid, MAX_EXPENSE_CENTS),
			store: 'Picnic',
			category: 'lebensmittel',
			source: 'picnic'
		}).catch((e: unknown) => console.error('Picnic-Ausgabe', e));
	}
	publish(family.id, 'shopping');
	return { missing, stored, total: paid };
}

/** Familien nicht öfter als so bei Picnic nach dem Korb fragen */
const CUTOFF_CHECK_MS = 30 * 60 * 1000;
const lastCutoffCheck = new Map<string, number>();

/** Am Vorabend: „Bestellschluss heute um 22 Uhr – im Korb …“ an die Eltern */
export async function sendPicnicCutoffs(now = new Date(), opts: { force?: boolean } = {}) {
	const rows = await db
		.select({ family: families })
		.from(picnicAccounts)
		.innerJoin(families, eq(families.id, picnicAccounts.familyId))
		.where(
			and(
				isNull(families.disabledAt),
				eq(picnicAccounts.pending2fa, false),
				isNull(picnicAccounts.lastError)
			)
		);
	let sent = 0;
	for (const { family } of rows) {
		const last = lastCutoffCheck.get(family.id) ?? 0;
		if (!opts.force && now.getTime() - last < CUTOFF_CHECK_MS) continue;
		lastCutoffCheck.set(family.id, now.getTime());
		const basket = await basketView(family.id).catch(() => null);
		if (!basket || !cutoffReminderDue(basket, now)) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `picnic-cutoff:${basket.cutOff}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		const count = basket.lines.reduce((n, l) => n + l.quantity, 0);
		const gap = basket.gapCents
			? ` · noch ${euro(basket.gapCents)} € bis zum Mindestbestellwert`
			: '';
		const warned = basket.lines.filter((l) => l.warnings.length).map((l) => l.name);
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'orga',
				title: `🛒 Picnic: Bestellschluss ${whenText(new Date(basket.cutOff!), family.timezone, now)}`,
				body: `Im Korb ${count === 1 ? 'liegt 1 Sache' : `liegen ${count} Sachen`} für ${euro(basket.totalCents)} €${gap}.${warned.length ? ` Achtung Allergie: ${warned.join(', ')}.` : ''}`,
				url: '/app/shopping/picnic',
				tag: 'picnic-cutoff'
			}
		);
		sent++;
	}
	return sent;
}
