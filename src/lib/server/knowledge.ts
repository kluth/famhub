/**
 * Familienwissen sammeln (P1): alles, was die KI für eine freie Frage braucht – nur lesend,
 * nach den Rechten der Person gefiltert (siehe `knowledgeText`).
 */
import { applianceLines } from './money.js';
import { and, asc, desc, eq, gte, isNull, lte, max, sql } from 'drizzle-orm';
import { forPerson } from '#lib/presence.js';
import { db } from './db/index.js';
import {
	deadlines,
	dishes,
	familyRules,
	googleAccounts,
	healthContacts,
	meals,
	medicationDoses,
	medications,
	pantryItems,
	parcels,
	shoppingItems,
	shoppingLists,
	type Family,
	type Member
} from './db/schema.js';
import { listEvents } from './calendar.js';
import { balances, type BoardChore } from './chores.js';
import {
	freeChildren,
	holidayFreeMap,
	listAbsences,
	listEscortChanges,
	listEscortPlan
} from './escort.js';
import { schoolHolidaysFor } from './holidays.js';
import { pickupsBetween } from './waste.js';
import { talliesThisWeek } from './rules.js';
import { topicLabel } from '../rules.js';
import { ABSENCE_REASONS, escortDay, isAbsenceReason } from '#lib/escort.js';
import { holidayName, schoolHolidayOn } from '#lib/holidays.js';
import { ageOn } from '#lib/greeting.js';
import { addDays } from '#lib/chores/schedule.js';
import { knowledgeText, type Access, type Snapshot } from '#lib/knowledge.js';

const DAYS_AHEAD = 7;

function isoDay(at: Date, timezone: string) {
	return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(at);
}
function hm(at: Date, timezone: string) {
	return new Intl.DateTimeFormat('de-DE', {
		timeZone: timezone,
		hour: '2-digit',
		minute: '2-digit'
	}).format(at);
}

/** Wer fragt – und darf was hören? */
export function accessFor(
	family: Pick<Family, 'babysitterUntil'>,
	speaker: Member | null,
	now = new Date()
): Access {
	return {
		level: !speaker ? 'guest' : speaker.role === 'parent' ? 'parent' : 'child',
		viewerId: speaker?.id ?? null,
		babysitter: !!family.babysitterUntil && family.babysitterUntil > now
	};
}

export async function familySnapshot(
	family: Family,
	members: Member[],
	board: BoardChore[],
	today: string,
	access: Access,
	now = new Date()
): Promise<Snapshot> {
	const tz = family.timezone;
	const fid = family.id;
	const days = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i));
	const last = days[days.length - 1];
	const name = (id: string | null | undefined) =>
		members.find((m) => m.id === id)?.displayName ?? null;
	const children = members.filter((m) => m.role === 'child');
	const from = new Date(`${today}T00:00:00Z`);
	from.setUTCDate(from.getUTCDate() - 1);
	const to = new Date(`${last}T00:00:00Z`);
	to.setUTCDate(to.getUTCDate() + 2);

	const [
		events,
		google,
		school,
		holidayFree,
		plan,
		changes,
		absenceRows,
		points,
		mealRows,
		dishRows,
		pantry,
		shopping,
		meds,
		lastDoses,
		openDeadlines,
		parcelRows,
		waste,
		contacts,
		rules,
		tallyRows,
		applianceRows
	] = await Promise.all([
		listEvents(
			fid,
			from,
			to,
			access.viewerId ? { kind: 'member', memberId: access.viewerId } : { kind: 'kiosk' }
		),
		db
			.select({ lastSyncAt: googleAccounts.lastSyncAt, error: googleAccounts.lastError })
			.from(googleAccounts)
			.where(eq(googleAccounts.familyId, fid)),
		schoolHolidaysFor(family.state),
		holidayFreeMap(fid),
		listEscortPlan(fid),
		listEscortChanges(fid, today, addDays(today, 1)),
		listAbsences(fid, today, addDays(today, 14)),
		balances(fid),
		db
			.select({ day: meals.date, title: meals.title })
			.from(meals)
			.where(and(eq(meals.familyId, fid), gte(meals.date, today), lte(meals.date, last)))
			.orderBy(asc(meals.date)),
		db
			.select({ name: dishes.name, servings: dishes.servings, ingredients: dishes.ingredients })
			.from(dishes)
			.where(eq(dishes.familyId, fid))
			.orderBy(asc(dishes.name))
			.limit(200),
		db
			.select({
				name: pantryItems.name,
				quantity: pantryItems.quantity,
				expiresOn: pantryItems.expiresOn
			})
			.from(pantryItems)
			.where(eq(pantryItems.familyId, fid))
			.orderBy(asc(pantryItems.name)),
		db
			.select({
				list: shoppingLists.name,
				name: shoppingItems.name,
				quantity: shoppingItems.quantity,
				store: shoppingItems.offerStore,
				cents: shoppingItems.offerPriceCents,
				hiddenFrom: shoppingItems.hiddenFrom
			})
			.from(shoppingItems)
			.innerJoin(shoppingLists, eq(shoppingLists.id, shoppingItems.listId))
			.where(and(eq(shoppingItems.familyId, fid), eq(shoppingItems.checked, false))),
		db
			.select()
			.from(medications)
			.where(
				and(
					eq(medications.familyId, fid),
					sql`(${medications.endOn} is null or ${medications.endOn} >= ${today})`
				)
			),
		db
			.select({ id: medicationDoses.medicationId, at: max(medicationDoses.givenAt) })
			.from(medicationDoses)
			.where(eq(medicationDoses.familyId, fid))
			.groupBy(medicationDoses.medicationId),
		db
			.select({ title: deadlines.title, due: deadlines.due, memberId: deadlines.memberId })
			.from(deadlines)
			.where(
				and(
					eq(deadlines.familyId, fid),
					isNull(deadlines.doneAt),
					lte(deadlines.due, addDays(today, 60))
				)
			)
			.orderBy(asc(deadlines.due))
			.limit(20),
		db
			.select()
			.from(parcels)
			.where(and(eq(parcels.familyId, fid), eq(parcels.gift, false), isNull(parcels.deliveredAt)))
			.orderBy(desc(parcels.expectedFrom))
			.limit(10),
		pickupsBetween(fid, today, last),
		db
			.select({ name: healthContacts.name, phone: healthContacts.phone })
			.from(healthContacts)
			.where(eq(healthContacts.familyId, fid))
			.orderBy(asc(healthContacts.position)),
		db
			.select()
			.from(familyRules)
			.where(
				and(
					eq(familyRules.familyId, fid),
					eq(familyRules.status, 'active'),
					sql`(${familyRules.validFrom} is null or ${familyRules.validFrom} <= ${today})`
				)
			)
			.orderBy(asc(familyRules.topic)),
		talliesThisWeek(fid, today),
		applianceLines(fid, today)
	]);

	const childIds = children.map((c) => c.id);
	const escorts: Snapshot['escorts'] = [];
	for (const day of [today, addDays(today, 1)]) {
		const free = freeChildren(day, family.state, school, holidayFree, childIds, absenceRows);
		for (const e of escortDay(childIds, plan, changes, day, free)) {
			escorts.push({
				day,
				child: name(e.memberId) ?? '?',
				kind: e.kind,
				who: e.status === 'open' || e.status === 'off' ? null : (e.driver ?? name(e.escortId)),
				time: e.time,
				status: e.status
			});
		}
	}

	const syncs = google.filter((g) => g.lastSyncAt || g.error);
	const lastDose = new Map(lastDoses.map((d) => [d.id, d.at]));
	const euro = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

	return {
		now,
		today,
		timezone: tz,
		people: members.map((m) => ({
			id: m.id,
			name: m.displayName,
			child: m.role === 'child',
			age: ageOn(m.birthday, today),
			bedtime: m.bedtime,
			healthNotes: m.healthNotes
		})),
		days: days.slice(0, 3).map((day) => {
			const ferien = schoolHolidayOn(day, school);
			const holiday = holidayName(day, family.state);
			const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
			return {
				day,
				off: holiday
					? `Feiertag ${holiday}`
					: ferien
						? `${ferien.name} bis ${ferien.end.slice(8, 10)}.${ferien.end.slice(5, 7)}.`
						: null,
				weekend: weekday === 0 || weekday === 6
			};
		}),
		calendar: {
			events: events
				.flatMap((e) => {
					const day = e.allDay ? (e.startDate ?? today) : isoDay(e.startAt, tz);
					if (day < today || day > last) return [];
					return [
						{
							title: e.title,
							day,
							time: e.allDay ? null : hm(e.startAt, tz),
							who: (e.memberIds ?? []).map(name).filter((n): n is string => !!n),
							location: e.location
						}
					];
				})
				.sort((a, b) => (a.day + (a.time ?? '')).localeCompare(b.day + (b.time ?? ''))),
			google: syncs.length
				? {
						lastSyncAt:
							syncs
								.map((g) => g.lastSyncAt)
								.filter((d): d is Date => !!d)
								.sort((a, b) => a.getTime() - b.getTime())[0] ?? null,
						error: syncs.find((g) => g.error)?.error ?? null
					}
				: null
		},
		escorts,
		absences: absenceRows.map((a) => ({
			name: name(a.memberId) ?? '?',
			from: a.fromDay,
			to: a.toDay,
			reason: isAbsenceReason(a.reason) ? ABSENCE_REASONS[a.reason].label : a.reason
		})),
		chores: board.flatMap((c) =>
			c.slots.map((slot) => ({
				title: c.title,
				who: name(slot.memberId),
				done: !!slot.done,
				by: slot.done ? name(slot.done.memberId) : null
			}))
		),
		points: children.map((c) => ({ name: c.displayName, points: points[c.id] ?? 0 })),
		meals: mealRows,
		dishes: dishRows.map((d) => ({ ...d, ingredients: d.ingredients.join('\n') || null })),
		pantry,
		shopping: shopping
			.filter((i) => forPerson(i, access.viewerId))
			.map((i) => ({
				list: i.list,
				name: i.name,
				quantity: i.quantity,
				offer: i.store && i.cents !== null ? `${i.store} ${euro(i.cents)}` : null
			})),
		medications: meds.map((m) => ({
			person: name(m.memberId) ?? '?',
			name: m.name,
			dose: m.dose,
			times: m.times.length ? m.times.join(', ') : null,
			asNeeded: m.asNeeded,
			lastGiven: lastDose.get(m.id) ?? null,
			note: m.note
		})),
		deadlines: openDeadlines.map((d) => ({ title: d.title, due: d.due, who: name(d.memberId) })),
		appliances: applianceRows,
		parcels: parcelRows
			.filter((p) => forPerson(p, access.viewerId))
			.map((p) => ({
				label: p.label ?? `${p.carrier} ${p.number.slice(-4)}`,
				status: p.statusText ?? p.status,
				expected: p.expectedFrom
					? `${isoDay(p.expectedFrom, tz).slice(8, 10)}.${isoDay(p.expectedFrom, tz).slice(5, 7)}.`
					: null
			})),
		waste: waste.map((w) => ({ day: w.date, label: w.label ?? w.type })),
		wasteFeed: family.wasteIcalUrl
			? { syncedAt: family.wasteSyncedAt, error: family.wasteError }
			: null,
		babysitter: { note: family.babysitterNote, contacts },
		tallies: [
			...tallyRows
				.reduce((map, t) => {
					const key = `${t.memberId}|${t.label}`;
					const hit = map.get(key) ?? { name: name(t.memberId) ?? '?', label: t.label, count: 0 };
					hit.count++;
					return map.set(key, hit);
				}, new Map<string, { name: string; label: string; count: number }>())
				.values()
		],
		rules: rules.map((r) => ({
			text: r.text,
			topic: topicLabel(r.topic),
			who: r.memberIds.map(name).filter((n): n is string => !!n),
			author: name(r.authorId),
			since: r.validFrom
				? `${r.validFrom.slice(8, 10)}.${r.validFrom.slice(5, 7)}.${r.validFrom.slice(0, 4)}`
				: null
		}))
	};
}

/** Fertiger Text für <familie> */
export async function familyKnowledge(
	family: Family,
	members: Member[],
	board: BoardChore[],
	today: string,
	speaker: Member | null,
	question: string,
	now = new Date()
): Promise<string> {
	const access = accessFor(family, speaker, now);
	const snapshot = await familySnapshot(family, members, board, today, access, now);
	return knowledgeText(snapshot, access, question);
}
