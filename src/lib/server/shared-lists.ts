/**
 * Listen per Link (AM-23): „Wer bringt was?“ fürs Klassenfest oder die Fahrgemeinschaft.
 * Andere Haushalte brauchen kein Konto – nur den geheimen Link. Nach dem Ablauf ist der
 * Link tot und die Liste samt fremder Namen gelöscht.
 */
import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { sharedListItems, sharedLists } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TOKEN = /^[A-Za-z0-9_-]{20,40}$/;
export const MAX_SHARED_LISTS = 20;
export const MAX_ITEMS = 60;
/** So viele Zeilen dürfen andere höchstens ergänzen */
export const MAX_EXTERNAL_ITEMS = 30;
export const MAX_DAYS = 180;

/** Abgelaufene Listen weg – mit den Namen der anderen Haushalte */
async function purge(familyId: string | null, today: string) {
	await db
		.delete(sharedLists)
		.where(
			familyId
				? and(eq(sharedLists.familyId, familyId), lt(sharedLists.expiresOn, today))
				: lt(sharedLists.expiresOn, today)
		);
}

async function itemsOf(listIds: string[]) {
	if (!listIds.length) return [];
	return db
		.select()
		.from(sharedListItems)
		.where(inArray(sharedListItems.listId, listIds))
		.orderBy(asc(sharedListItems.createdAt));
}

export async function listSharedLists(familyId: string, today: string) {
	await purge(familyId, today);
	const lists = await db
		.select()
		.from(sharedLists)
		.where(eq(sharedLists.familyId, familyId))
		.orderBy(desc(sharedLists.createdAt));
	const items = await itemsOf(lists.map((l) => l.id));
	return lists.map((l) => ({ ...l, items: items.filter((i) => i.listId === l.id) }));
}

function lines(text: string) {
	return [
		...new Set(
			text
				.split(/\r?\n/)
				.map((l) =>
					l
						.replace(/^[-*•\s]+/, '')
						.trim()
						.slice(0, 80)
				)
				.filter(Boolean)
		)
	];
}

export async function createSharedList(familyId: string, form: FormData, today: string) {
	const title = str(form, 'title', { label: 'Titel', max: 60 });
	const note = raw(form, 'note').trim().slice(0, 300) || null;
	const expiresOn = raw(form, 'expiresOn') || addDays(today, 30);
	if (!DATE.test(expiresOn) || expiresOn < today || expiresOn > addDays(today, MAX_DAYS)) {
		throw new FormError(`Der Link gilt höchstens ${MAX_DAYS} Tage.`, 'expiresOn');
	}
	const items = lines(raw(form, 'items'));
	if (items.length > MAX_ITEMS) throw new FormError(`Höchstens ${MAX_ITEMS} Zeilen.`, 'items');
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(sharedLists)
		.where(eq(sharedLists.familyId, familyId));
	if (n >= MAX_SHARED_LISTS) throw new FormError('Es gibt schon sehr viele geteilte Listen.');
	const [list] = await db
		.insert(sharedLists)
		.values({
			familyId,
			title,
			note,
			token: randomBytes(18).toString('base64url'),
			expiresOn,
			othersAdd: form.get('othersAdd') === 'on'
		})
		.returning({ id: sharedLists.id });
	if (items.length) {
		await db.insert(sharedListItems).values(items.map((text) => ({ listId: list.id, text })));
	}
	publish(familyId, 'family');
}

async function ownList(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [l] = await db
		.select()
		.from(sharedLists)
		.where(and(eq(sharedLists.id, id), eq(sharedLists.familyId, familyId)));
	return l ?? null;
}

export async function addOwnItem(familyId: string, listId: string, text: string) {
	const list = await ownList(familyId, listId);
	if (!list) throw new FormError('Liste nicht gefunden.');
	const t = text.trim().slice(0, 80);
	if (!t) throw new FormError('Bitte etwas eintragen.', 'text');
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(sharedListItems)
		.where(eq(sharedListItems.listId, list.id));
	if (n >= MAX_ITEMS) throw new FormError(`Höchstens ${MAX_ITEMS} Zeilen.`);
	await db.insert(sharedListItems).values({ listId: list.id, text: t });
	publish(familyId, 'family');
}

/** In der Familie: „Das nehmen wir“ oder wieder freigeben */
export async function takeOwn(familyId: string, itemId: string, name: string | null) {
	if (!UUID.test(itemId)) return;
	const [it] = await db
		.select({ id: sharedListItems.id, listId: sharedListItems.listId })
		.from(sharedListItems)
		.innerJoin(sharedLists, eq(sharedLists.id, sharedListItems.listId))
		.where(and(eq(sharedListItems.id, itemId), eq(sharedLists.familyId, familyId)));
	if (!it) throw new FormError('Zeile nicht gefunden.');
	await db.update(sharedListItems).set({ takenBy: name }).where(eq(sharedListItems.id, it.id));
	publish(familyId, 'family');
}

export async function removeOwnItem(familyId: string, itemId: string) {
	if (!UUID.test(itemId)) return;
	const [it] = await db
		.select({ id: sharedListItems.id })
		.from(sharedListItems)
		.innerJoin(sharedLists, eq(sharedLists.id, sharedListItems.listId))
		.where(and(eq(sharedListItems.id, itemId), eq(sharedLists.familyId, familyId)));
	if (it) await db.delete(sharedListItems).where(eq(sharedListItems.id, it.id));
	publish(familyId, 'family');
}

export async function removeSharedList(familyId: string, id: string) {
	const list = await ownList(familyId, id);
	if (list) await db.delete(sharedLists).where(eq(sharedLists.id, list.id));
	publish(familyId, 'family');
}

// ─── von außen, nur mit dem Link ───

export async function sharedListByToken(token: string, today: string) {
	if (!TOKEN.test(token)) return null;
	await purge(null, today);
	const [list] = await db.select().from(sharedLists).where(eq(sharedLists.token, token));
	if (!list) return null;
	return { ...list, items: await itemsOf([list.id]) };
}

export async function takeByToken(token: string, itemId: string, name: string, today: string) {
	const list = await sharedListByToken(token, today);
	if (!list || !UUID.test(itemId)) throw new FormError('Diese Liste gibt es nicht (mehr).');
	const done = await db
		.update(sharedListItems)
		.set({ takenBy: name })
		.where(
			and(
				eq(sharedListItems.id, itemId),
				eq(sharedListItems.listId, list.id),
				isNull(sharedListItems.takenBy)
			)
		)
		.returning({ id: sharedListItems.id });
	if (!done.length) throw new FormError('Das hat gerade schon jemand übernommen.');
	publish(list.familyId, 'family');
}

export async function addByToken(token: string, text: string, name: string, today: string) {
	const list = await sharedListByToken(token, today);
	if (!list) throw new FormError('Diese Liste gibt es nicht (mehr).');
	if (!list.othersAdd) throw new FormError('Hier können nur die Gastgeber Zeilen ergänzen.');
	const t = text.trim().slice(0, 80);
	if (!t) throw new FormError('Bitte eintragen, was du mitbringst.', 'text');
	if (
		list.items.filter((i) => i.external).length >= MAX_EXTERNAL_ITEMS ||
		list.items.length >= MAX_ITEMS
	) {
		throw new FormError('Die Liste ist voll.');
	}
	await db
		.insert(sharedListItems)
		.values({ listId: list.id, text: t, takenBy: name, external: true });
	publish(list.familyId, 'family');
}
