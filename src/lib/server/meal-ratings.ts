/** Wer isst mit, „war lecker“ und das Geburtstagskind (P10) */
import { and, eq, gte, inArray } from 'drizzle-orm';
import { db } from './db/index.js';
import { mealRatings, meals, type Family, type Member } from './db/schema.js';
import { publish } from './events.js';
import { FormError } from './validation.js';
import { listAbsences } from './escort.js';
import { listMensa, mensaDays } from './courses.js';
import { listFamilyMembers } from './families.js';
import { todayFor } from './today.js';
import { absentOn } from '#lib/escort.js';
import { addDays } from '#lib/chores/schedule.js';
import { hourIn } from '#lib/time.js';
import type { MealSlot } from '#lib/meals.js';
import {
	birthdaysOn,
	mealEaters,
	rateReply,
	rateTarget,
	tastes,
	type Eater,
	type EatersInfo
} from '#lib/eaters.js';

/** So weit zurück zählen Bewertungen für Vorschläge */
const RATING_DAYS = 365;

const eaterOf = (m: Member): Eater => ({
	id: m.id,
	name: m.displayName,
	role: m.role,
	birthday: m.birthday
});

/** Esser je Tag und Mahlzeit, Schlüssel `YYYY-MM-DD|slot` */
export async function eatersFor(
	family: Pick<Family, 'id' | 'state'>,
	from: string,
	to: string,
	guests: Map<string, number> = new Map()
): Promise<{ eaters: Map<string, EatersInfo>; people: Eater[] }> {
	const [people, absences, mensa] = await Promise.all([
		listFamilyMembers(family.id),
		listAbsences(family.id, from, to),
		listMensa(family.id).then((plans) => mensaDays(family, plans, from, to))
	]);
	const eaters = new Map<string, EatersInfo>();
	const list = people.map(eaterOf);
	for (let day = from; day <= to; day = addDays(day, 1)) {
		const away = new Map(
			[...absentOn(absences, day).keys()].map((id) => [
				id,
				absences.find((a) => a.memberId === id && a.fromDay <= day && a.toDay >= day)?.reason ??
					'off'
			])
		);
		for (const slot of ['lunch', 'dinner'] as MealSlot[]) {
			const k = `${day}|${slot}`;
			eaters.set(
				k,
				mealEaters({
					people: list,
					slot,
					absent: away,
					mensa: mensa.get(day) ?? [],
					guests: guests.get(k) ?? 0
				})
			);
		}
	}
	return { eaters, people: list };
}

/** Geburtstagskinder je Tag im Zeitraum */
export function birthdaysBetween(people: Eater[], from: string, to: string) {
	const out = new Map<string, { id: string; name: string }[]>();
	for (let day = from; day <= to; day = addDays(day, 1)) {
		const kids = birthdaysOn(people, day).map((p) => ({ id: p.id, name: p.name }));
		if (kids.length) out.set(day, kids);
	}
	return out;
}

export async function familyTaste(familyId: string, today: string, people: Eater[]) {
	const ratings = await db
		.select({
			dishId: mealRatings.dishId,
			title: mealRatings.title,
			memberId: mealRatings.memberId,
			rating: mealRatings.rating
		})
		.from(mealRatings)
		.where(
			and(
				eq(mealRatings.familyId, familyId),
				gte(mealRatings.createdAt, new Date(Date.parse(addDays(today, -RATING_DAYS))))
			)
		)
		.orderBy(mealRatings.createdAt);
	return tastes(ratings, new Map(people.map((p) => [p.id, p.name])));
}

export async function ratingsFor(familyId: string, mealIds: string[]) {
	if (!mealIds.length) return [];
	return db
		.select({
			mealId: mealRatings.mealId,
			memberId: mealRatings.memberId,
			rating: mealRatings.rating
		})
		.from(mealRatings)
		.where(and(eq(mealRatings.familyId, familyId), inArray(mealRatings.mealId, mealIds)));
}

export async function rateMeal(
	familyId: string,
	mealId: string,
	member: Pick<Member, 'id'>,
	rating: number,
	today: string
) {
	if (!/^[0-9a-f-]{36}$/i.test(mealId)) throw new FormError('Mahlzeit nicht gefunden.');
	const [meal] = await db
		.select()
		.from(meals)
		.where(and(eq(meals.id, mealId), eq(meals.familyId, familyId)));
	if (!meal) throw new FormError('Mahlzeit nicht gefunden.');
	if (meal.date > today) throw new FormError('Bewerten geht erst, wenn es das Essen gab.');
	const value = rating > 0 ? 1 : rating < 0 ? -1 : 0;
	if (!value) {
		await db
			.delete(mealRatings)
			.where(and(eq(mealRatings.mealId, mealId), eq(mealRatings.memberId, member.id)));
	} else {
		const values = { rating: value, dishId: meal.dishId, title: meal.title, createdAt: new Date() };
		await db
			.insert(mealRatings)
			.values({ familyId, mealId, memberId: member.id, ...values })
			.onConflictDoUpdate({ target: [mealRatings.mealId, mealRatings.memberId], set: values });
	}
	publish(familyId, 'meals');
	return meal;
}

/** „Das war lecker“ – welche Mahlzeit gemeint ist, ergibt sich aus der Uhrzeit */
export async function rateByVoice(
	family: Pick<Family, 'id' | 'timezone'>,
	member: Member,
	rating: number,
	now = new Date()
) {
	const today = todayFor(family, now);
	const target = rateTarget(hourIn(now, family.timezone));
	const day = addDays(today, target.dayOffset);
	const rows = await db
		.select()
		.from(meals)
		.where(and(eq(meals.familyId, family.id), eq(meals.date, day)));
	const meal = target.slots.map((s) => rows.find((m) => m.slot === s)).find(Boolean);
	if (!meal) return 'Für eben steht kein Essen im Plan – dann kann ich es mir nicht merken.';
	await rateMeal(family.id, meal.id, member, rating, today);
	return rateReply(member.displayName, meal.title, rating);
}

/** Portionen für ein Gericht heute: so viele, wie mitessen */
export async function portionsToday(
	family: Pick<Family, 'id' | 'state' | 'timezone'>,
	dishId: string
) {
	const today = todayFor(family);
	const rows = await db
		.select()
		.from(meals)
		.where(and(eq(meals.familyId, family.id), eq(meals.date, today), eq(meals.dishId, dishId)));
	const meal = rows.find((m) => m.slot === 'dinner') ?? rows[0];
	if (!meal) return null;
	const { eaters } = await eatersFor(
		family,
		today,
		today,
		new Map([[`${today}|${meal.slot}`, meal.guests]])
	);
	return eaters.get(`${today}|${meal.slot}`)?.count ?? null;
}
