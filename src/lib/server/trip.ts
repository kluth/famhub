/**
 * „Wir sind verreist“ (P16): eine Reise für die ganze Familie. Sie trägt für alle eine
 * Abwesenheit ein (damit ruhen Aufgaben, Rotation, Garten, Bringen/Abholen und Müll-Mitteilungen),
 * schützt das Tablet, legt den Rückkehr-Korb auf die Einkaufsliste und begrüßt bei der Rückkehr.
 */
import { and, asc, eq, gt, gte, inArray, isNull, lte } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import {
	absences,
	families,
	handoverLinks,
	members,
	noticeLog,
	sitterChecks,
	trips,
	type Family,
	type Member
} from './db/schema.js';
import { listEvents } from './calendar.js';
import { freeChildren, holidayFreeMap, listAbsences } from './escort.js';
import { schoolHolidaysFor } from './holidays.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { addItem, listLists } from './shopping.js';
import { todayFor } from './today.js';
import { FormError, raw } from './validation.js';
import { pickupsBetween } from './waste.js';
import { addDays } from '#lib/chores/schedule.js';
import { hourIn, localTime } from '#lib/time.js';
import {
	MAX_BASKET,
	MAX_TRIP_DAYS,
	basketDay,
	isTripScreen,
	tripPhase,
	welcomeLines,
	type TripScreen
} from '#lib/trip.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

/** Die nächste oder laufende Reise (Rückkehr heute oder später) */
export async function currentTrip(familyId: string, today: string) {
	const [trip] = await db
		.select()
		.from(trips)
		.where(and(eq(trips.familyId, familyId), gte(trips.toDay, today)))
		.orderBy(asc(trips.fromDay))
		.limit(1);
	return trip ?? null;
}

export async function startTrip(
	family: Pick<Family, 'id' | 'timezone'>,
	actor: Pick<Member, 'id'>,
	form: FormData
) {
	const today = todayFor(family);
	const fromDay = raw(form, 'from');
	const toDay = raw(form, 'to');
	if (!DATE.test(fromDay) || fromDay < today)
		throw new FormError('Abreise ab heute, bitte.', 'from');
	if (!DATE.test(toDay) || toDay <= fromDay) {
		throw new FormError('Die Rückkehr liegt nach der Abreise.', 'to');
	}
	if (toDay > addDays(fromDay, MAX_TRIP_DAYS)) {
		throw new FormError(`Höchstens ${MAX_TRIP_DAYS} Tage.`, 'to');
	}
	const screen = raw(form, 'screen');
	if (!isTripScreen(screen)) throw new FormError('Bitte wählen, was das Tablet zeigt.', 'screen');
	const basket = [
		...new Set(
			raw(form, 'basket')
				.split(/[\n,]/)
				.map((b) => b.trim().slice(0, 40))
				.filter(Boolean)
		)
	].slice(0, MAX_BASKET);
	if (await currentTrip(family.id, today)) {
		throw new FormError('Es ist schon eine Reise eingetragen – erst beenden.');
	}
	const people = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.familyId, family.id), inArray(members.role, ['parent', 'child'])));
	await db.transaction(async (tx) => {
		const [trip] = await tx
			.insert(trips)
			.values({ familyId: family.id, fromDay, toDay, screen, basket, createdBy: actor.id })
			.returning({ id: trips.id });
		await tx.insert(absences).values(
			people.map((p) => ({
				familyId: family.id,
				memberId: p.id,
				fromDay,
				toDay: addDays(toDay, -1),
				reason: 'vacation',
				note: 'Familienreise',
				tripId: trip.id,
				createdBy: actor.id
			}))
		);
	});
	publish(family.id, 'family');
	publish(family.id, 'chores');
}

/**
 * Reise beenden: geplant → gelöscht; unterwegs → heute zurück (Willkommen-Gruß bleibt);
 * am Rückkehrtag → gelöscht.
 */
export async function endTrip(family: Pick<Family, 'id' | 'timezone'>, id: string) {
	if (!UUID.test(id)) return;
	const [trip] = await db
		.select()
		.from(trips)
		.where(and(eq(trips.id, id), eq(trips.familyId, family.id)));
	if (!trip) return;
	const today = todayFor(family);
	if (tripPhase(trip, today) === 'away' && trip.fromDay < today) {
		const yesterday = addDays(today, -1);
		await db.transaction(async (tx) => {
			await tx.update(trips).set({ toDay: today }).where(eq(trips.id, trip.id));
			await tx
				.update(absences)
				.set({ toDay: yesterday })
				.where(and(eq(absences.tripId, trip.id), gte(absences.toDay, yesterday)));
		});
	} else {
		await db.delete(trips).where(eq(trips.id, trip.id));
	}
	publish(family.id, 'family');
	publish(family.id, 'chores');
}

/** Für das Tablet: verreist (Bildschirm) oder heute zurück (Willkommen) */
export async function kioskTrip(family: Pick<Family, 'id' | 'timezone' | 'state'>) {
	const today = todayFor(family);
	const trip = await currentTrip(family.id, today);
	if (!trip) return { away: null, welcome: null };
	const phase = tripPhase(trip, today);
	if (phase === 'away') {
		return { away: { screen: trip.screen as TripScreen }, welcome: null };
	}
	if (phase === 'welcome') return { away: null, welcome: await welcomeFor(family, trip) };
	return { away: null, welcome: null };
}

async function welcomeFor(
	family: Pick<Family, 'id' | 'timezone' | 'state'>,
	trip: typeof trips.$inferSelect
) {
	const today = trip.toDay;
	const tomorrow = addDays(today, 1);
	const [links, events, pickups, kids, school, holidayFree, away] = await Promise.all([
		db
			.select({ id: handoverLinks.id, name: handoverLinks.name })
			.from(handoverLinks)
			.where(
				and(
					eq(handoverLinks.familyId, family.id),
					eq(handoverLinks.kind, 'sitter'),
					lte(handoverLinks.fromDay, today),
					gte(handoverLinks.toDay, trip.fromDay)
				)
			),
		listEvents(
			family.id,
			new Date(`${addDays(today, -1)}T12:00:00Z`),
			new Date(`${addDays(tomorrow, 1)}T12:00:00Z`),
			{ kind: 'kiosk', activeId: null }
		),
		pickupsBetween(family.id, tomorrow, tomorrow),
		db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.familyId, family.id), eq(members.role, 'child'))),
		schoolHolidaysFor(family.state),
		holidayFreeMap(family.id),
		listAbsences(family.id, tomorrow, tomorrow)
	]);
	const checks = links.length
		? await db
				.select({ linkId: sitterChecks.linkId, photo: sitterChecks.photoMime })
				.from(sitterChecks)
				.where(
					and(
						inArray(
							sitterChecks.linkId,
							links.map((l) => l.id)
						),
						gte(sitterChecks.day, trip.fromDay),
						lte(sitterChecks.day, today)
					)
				)
		: [];
	const day = (d: Date) =>
		new Intl.DateTimeFormat('sv-SE', { timeZone: family.timezone }).format(d);
	const childIds = kids.map((k) => k.id);
	const free = freeChildren(tomorrow, family.state, school, holidayFree, childIds, away);
	const wday = new Date(`${tomorrow}T12:00:00Z`).getUTCDay();
	return welcomeLines({
		sitter: links.map((l) => ({
			name: l.name,
			count: checks.filter((c) => c.linkId === l.id).length,
			photos: checks.filter((c) => c.linkId === l.id && c.photo).length
		})),
		events: events.flatMap((e) => {
			const start = e.allDay ? e.startDate! : day(e.startAt);
			const when = start === today ? 'heute' : start === tomorrow ? 'morgen' : null;
			if (!when) return [];
			return [
				{
					title: e.title,
					when,
					time: e.allDay ? null : localTime(e.startAt, family.timezone)
				} as const
			];
		}),
		wasteTomorrow: pickups.map((p) => p.label).join(', ') || null,
		basket: trip.basket.length,
		schoolTomorrow:
			childIds.length > 0 && wday >= 1 && wday <= 5 && childIds.some((id) => !free.has(id))
	});
}

/**
 * Einmal am Tag: am Tag vor der Rückkehr den Rückkehr-Korb auf die erste Einkaufsliste legen,
 * am Rückkehrtag „Willkommen zurück“ an die Eltern.
 */
export async function sendTripNotices(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone, state: families.state })
		.from(families)
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const today = todayFor(family, now);
		const due = await db
			.select()
			.from(trips)
			.where(
				and(
					eq(trips.familyId, family.id),
					gt(trips.toDay, addDays(today, -1)),
					lte(trips.fromDay, today)
				)
			);
		for (const trip of due) {
			if (
				trip.basket.length &&
				basketDay(trip) === today &&
				(await once(family.id, `tripbasket:${trip.id}`))
			) {
				const [first] = await listLists(family.id);
				if (first) {
					for (const item of trip.basket) {
						await addItem({
							familyId: family.id,
							listId: first.id,
							input: item,
							memberId: null
						}).catch(() => {});
					}
					notify(
						{ familyId: family.id, onlyParents: true },
						{
							kind: 'orga',
							title: '🧺 Rückkehr-Korb steht auf der Einkaufsliste',
							body: `${trip.basket.join(', ')} – damit morgen nach der Rückkehr etwas im Kühlschrank ist.`,
							url: `/app/shopping/${first.id}`,
							tag: `tripbasket-${trip.id}`
						}
					);
					sent++;
				}
			}
			if (trip.toDay === today && (await once(family.id, `tripwelcome:${trip.id}`))) {
				const lines = await welcomeFor(family, trip);
				notify(
					{ familyId: family.id, onlyParents: true },
					{
						kind: 'family',
						title: '🏡 Willkommen zurück!',
						body: lines.length ? lines.join(' · ') : 'Schön, dass ihr wieder da seid.',
						url: '/app',
						tag: `tripwelcome-${trip.id}`
					}
				);
				sent++;
			}
		}
	}
	return sent;
}

async function once(familyId: string, key: string) {
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId, key })
		.onConflictDoNothing()
		.returning();
	return !!fresh;
}
