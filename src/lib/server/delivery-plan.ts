/** Lieferfenster & Feiertage (DZ-11, FM-25): Überblick, Hinweis 10 Tage vorher, Sprache */
import { and, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	families,
	meals,
	members,
	noticeLog,
	picnicAccounts,
	shoppingItems,
	sleepStays,
	type Family
} from './db/schema.js';
import { notify } from './notify.js';
import { picnicDelivery, readPicnicSlots, type PicnicSlot } from './picnic.js';
import { todayFor } from './today.js';
import {
	coverage,
	guestServings,
	holidayRush,
	rushText,
	shortDay,
	splitForRush
} from '#lib/delivery-plan.js';
import { localDate, localTime } from '#lib/time.js';

export const MAX_SLOTS = 12;

/** Reicht das Essen bis `next` (JJJJ-MM-TT)? */
export async function coverageUntil(
	family: Pick<Family, 'id'>,
	today: string,
	next: string | null
) {
	if (!next) return null;
	const [people, stays, planned] = await Promise.all([
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(members)
			.where(and(eq(members.familyId, family.id), inArray(members.role, ['parent', 'child']))),
		db
			.select({ arrive: sleepStays.arrive, depart: sleepStays.depart })
			.from(sleepStays)
			.where(
				and(
					eq(sleepStays.familyId, family.id),
					lt(sleepStays.arrive, next),
					gte(sleepStays.depart, today)
				)
			),
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(meals)
			.where(
				and(
					eq(meals.familyId, family.id),
					eq(meals.slot, 'dinner'),
					gte(meals.date, today),
					lt(meals.date, next)
				)
			)
	]);
	return coverage({
		today,
		nextDelivery: next,
		people: Math.max(1, people[0]?.n ?? 1),
		guestServings: guestServings(stays, today, next),
		plannedDinners: planned[0]?.n ?? 0
	});
}

/** Alles für den Abschnitt „Lieferfenster & Feiertage“ auf der Picnic-Seite */
export async function deliveryPlan(family: Family) {
	const today = todayFor(family);
	let slots: PicnicSlot[] = [];
	let slotError: string | null = null;
	try {
		slots = await readPicnicSlots(family.id);
	} catch (e) {
		slotError = e instanceof Error ? e.message : 'Picnic hat gerade nicht geantwortet.';
	}
	const rush = holidayRush(today, family.state);
	const items = rush
		? await db
				.select({ id: shoppingItems.id, name: shoppingItems.name })
				.from(shoppingItems)
				.where(and(eq(shoppingItems.familyId, family.id), eq(shoppingItems.checked, false)))
				.limit(200)
		: [];
	const booked = picnicDelivery(family.id);
	const firstSlot = slots.find((s) => s.available);
	const nextIso = booked?.start ?? firstSlot?.start ?? null;
	const next = nextIso ? localDate(new Date(nextIso), family.timezone) : null;
	return {
		slots: slots.slice(0, MAX_SLOTS).map((s) => ({
			day: localDate(new Date(s.start), family.timezone),
			from: localTime(new Date(s.start), family.timezone),
			to: localTime(new Date(s.end), family.timezone),
			cutOff: `${shortDay(localDate(new Date(s.cutOff), family.timezone))} ${localTime(new Date(s.cutOff), family.timezone)}`,
			available: s.available,
			selected: s.selected,
			minimumCents: s.minimumCents
		})),
		slotError,
		booked: !!booked,
		rush: rush ? { ...rush, text: rushText(rush) } : null,
		split: rush ? splitForRush(items) : null,
		coverage: await coverageUntil(family, today, next)
	};
}

/** Sprache: „Reicht das Essen bis zur nächsten Lieferung?“ */
export async function coverageAnswer(family: Family): Promise<string> {
	const today = todayFor(family);
	const booked = picnicDelivery(family.id);
	const rush = holidayRush(today, family.state);
	const next = booked ? localDate(new Date(booked.start), family.timezone) : null;
	const c = await coverageUntil(family, today, next);
	const warn = rush ? ` Achtung: ${rushText(rush)}` : '';
	if (!c) return `Es ist gerade keine Lieferung gebucht.${warn}`;
	return c.text + warn;
}

/** Zehn Tage vor einem Feiertag ohne Lieferung: einmal Bescheid an die Eltern */
export async function sendRushNotices(now = new Date()) {
	const rows = await db
		.select({ family: families })
		.from(picnicAccounts)
		.innerJoin(families, eq(families.id, picnicAccounts.familyId))
		.where(and(isNull(families.disabledAt), eq(picnicAccounts.pending2fa, false)));
	let sent = 0;
	for (const { family } of rows) {
		const rush = holidayRush(todayFor(family, now), family.state);
		if (!rush) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `picnic-rush:${rush.first}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'orga',
				title: `🛒 ${rush.names.join(' und ')}: Picnic liefert ${rush.closedDays} Tage nicht`,
				body: `${rushText(rush)} Tipp: Haltbares früh bestellen, Frisches für ${shortDay(rush.lastBefore)}.`,
				url: '/app/shopping/picnic',
				tag: 'picnic-rush'
			}
		);
		sent++;
	}
	return sent;
}
