/**
 * Fotos mit Personen und Veto, „Moment merken“, Aufbewahrung und Jahresrückblick.
 * Kennzahlen eines Jahres werden festgehalten, bevor alte Fotos gelöscht werden.
 */
import { and, desc, eq, gte, inArray, isNotNull, lt, ne, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	choreCompletions,
	events,
	families,
	meals,
	members,
	noticeLog,
	outings,
	photos,
	pointsLedger,
	yearReviews,
	type Family,
	type Member
} from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError } from './validation.js';
import { keepCutoff, isReviewTime, type YearStats } from '#lib/memories.js';
import { hourIn, localDate, zonedToUtc } from '#lib/time.js';

const UUID = /^[0-9a-f-]{36}$/i;

async function photoOf(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Foto nicht gefunden.');
	const [row] = await db
		.select({
			id: photos.id,
			addedBy: photos.addedBy,
			people: photos.people,
			veto: photos.veto
		})
		.from(photos)
		.where(and(eq(photos.id, id), eq(photos.familyId, familyId)));
	if (!row) throw new FormError('Foto nicht gefunden.');
	return row;
}

/**
 * Personen, „merken“ und „nicht zeigen“ setzen – Eltern und wer das Foto hinzugefügt hat.
 * Das Veto einer abgebildeten Person bleibt davon unberührt.
 */
export async function savePhotoMeta(
	familyId: string,
	id: string,
	member: Pick<Member, 'id' | 'role'>,
	input: { people: string[]; keep: boolean; hidden: boolean }
) {
	const photo = await photoOf(familyId, id);
	if (member.role !== 'parent' && photo.addedBy !== member.id) {
		throw new FormError('Nur Eltern oder wer das Foto hinzugefügt hat, können es bearbeiten.');
	}
	const known = await db
		.select({ id: members.id })
		.from(members)
		.where(
			and(
				eq(members.familyId, familyId),
				inArray(
					members.id,
					input.people.filter((p) => UUID.test(p))
				)
			)
		);
	// Reihenfolge wie im Formular
	const people = input.people.filter((p) => known.some((k) => k.id === p));
	await db
		.update(photos)
		.set({
			people,
			// Wer nicht mehr drauf ist, hat auch kein Veto mehr
			veto: photo.veto.filter((v) => people.includes(v)),
			keep: input.keep,
			hidden: input.hidden
		})
		.where(eq(photos.id, photo.id));
	publish(familyId, 'photos');
}

/** Abgebildete Person: „Ich möchte nicht gezeigt werden“ – oder wieder erlauben */
export async function setVeto(familyId: string, id: string, memberId: string, on: boolean) {
	const photo = await photoOf(familyId, id);
	if (!photo.people.includes(memberId)) {
		throw new FormError('Nur wer auf dem Foto ist, kann widersprechen.');
	}
	const veto = on
		? [...new Set([...photo.veto, memberId])]
		: photo.veto.filter((v) => v !== memberId);
	await db.update(photos).set({ veto }).where(eq(photos.id, photo.id));
	publish(familyId, 'photos');
}

/** Daumen runter am Tablet: nicht mehr in der Diashow (in der App wieder einblendbar) */
export async function hidePhoto(familyId: string, id: string) {
	if (!UUID.test(id)) return false;
	const rows = await db
		.update(photos)
		.set({ hidden: true })
		.where(and(eq(photos.id, id), eq(photos.familyId, familyId)))
		.returning({ id: photos.id });
	if (rows.length) publish(familyId, 'photos');
	return rows.length > 0;
}

/** Alle Fotos vor einem Tag löschen (gemerkte bleiben) – vorher Kennzahlen festhalten */
export async function deletePhotosBefore(family: Pick<Family, 'id' | 'timezone'>, day: string) {
	const before = zonedToUtc(day, '00:00', family.timezone);
	await keepYearsBefore(family, before);
	const rows = await db
		.delete(photos)
		.where(
			and(
				eq(photos.familyId, family.id),
				eq(photos.keep, false),
				lt(sql`coalesce(${photos.takenAt}, ${photos.createdAt})`, before.toISOString())
			)
		)
		.returning({ id: photos.id });
	if (rows.length) publish(family.id, 'photos');
	return rows.length;
}

export async function setPhotoKeep(familyId: string, months: number | null) {
	await db.update(families).set({ photoKeepMonths: months }).where(eq(families.id, familyId));
}

/** Täglich: Fotos älter als die Aufbewahrung löschen */
export async function prunePhotos(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone, months: families.photoKeepMonths })
		.from(families)
		.where(isNotNull(families.photoKeepMonths));
	for (const f of list) {
		if (!f.months) continue;
		const cutoff = keepCutoff(now, f.months);
		await deletePhotosBefore(f, localDate(cutoff, f.timezone));
	}
}

// ── Jahresrückblick ─────────────────────────────────────────────────────────

/** Kennzahlen eines Jahres, frisch aus den Daten */
export async function computeYear(
	family: Pick<Family, 'id' | 'timezone'>,
	year: number
): Promise<YearStats> {
	const from = `${year}-01-01`;
	const to = `${year + 1}-01-01`;
	const start = zonedToUtc(from, '00:00', family.timezone);
	const end = zonedToUtc(to, '00:00', family.timezone);
	const fid = family.id;
	const photoAt = sql`coalesce(${photos.takenAt}, ${photos.createdAt})`;
	const [ev, chores, points, mealCount, dishes, pics, trips, moments] = await Promise.all([
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(events)
			.where(
				and(
					eq(events.familyId, fid),
					gte(events.startAt, start),
					lt(events.startAt, end),
					sql`${events.deletedAt} is null`
				)
			),
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(choreCompletions)
			.where(
				and(
					eq(choreCompletions.familyId, fid),
					gte(choreCompletions.doneOn, from),
					lt(choreCompletions.doneOn, to)
				)
			),
		db
			.select({ name: members.displayName, points: sql<number>`sum(${pointsLedger.delta})::int` })
			.from(pointsLedger)
			.innerJoin(members, eq(members.id, pointsLedger.memberId))
			.where(
				and(
					eq(pointsLedger.familyId, fid),
					ne(pointsLedger.kind, 'reward'),
					gte(pointsLedger.createdAt, start),
					lt(pointsLedger.createdAt, end)
				)
			)
			.groupBy(members.displayName)
			.orderBy(desc(sql`sum(${pointsLedger.delta})`)),
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(meals)
			.where(and(eq(meals.familyId, fid), gte(meals.date, from), lt(meals.date, to))),
		db
			.select({ title: meals.title, times: sql<number>`count(*)::int` })
			.from(meals)
			.where(and(eq(meals.familyId, fid), gte(meals.date, from), lt(meals.date, to)))
			.groupBy(meals.title)
			.orderBy(desc(sql`count(*)`), meals.title)
			.limit(3),
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(photos)
			.where(
				and(
					eq(photos.familyId, fid),
					gte(photoAt, start.toISOString()),
					lt(photoAt, end.toISOString())
				)
			),
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(outings)
			.where(and(eq(outings.familyId, fid), gte(outings.doneOn, from), lt(outings.doneOn, to))),
		db
			.select({ id: photos.id })
			.from(photos)
			.where(
				and(
					eq(photos.familyId, fid),
					eq(photos.keep, true),
					eq(photos.hidden, false),
					sql`cardinality(${photos.veto}) = 0`,
					gte(photoAt, start.toISOString()),
					lt(photoAt, end.toISOString())
				)
			)
			.orderBy(photoAt)
			.limit(12)
	]);
	return {
		events: ev[0]?.n ?? 0,
		choresDone: chores[0]?.n ?? 0,
		points: points.filter((p) => p.points > 0),
		meals: mealCount[0]?.n ?? 0,
		topDishes: dishes,
		photos: pics[0]?.n ?? 0,
		outings: trips[0]?.n ?? 0,
		moments: moments.map((m) => m.id)
	};
}

/** Ein vergangenes Jahr festhalten (einmal; danach bleibt der Stand, auch wenn Daten gehen) */
export async function storeYear(family: Pick<Family, 'id' | 'timezone'>, year: number) {
	const stats = await computeYear(family, year);
	await db.insert(yearReviews).values({ familyId: family.id, year, stats }).onConflictDoNothing();
}

/** Abgeschlossene Jahre bis `before` festhalten, die es noch nicht gibt (das laufende nicht) */
async function keepYearsBefore(family: Pick<Family, 'id' | 'timezone'>, before: Date) {
	const thisYear = Number(localDate(new Date(), family.timezone).slice(0, 4));
	const last = Math.min(
		Number(localDate(new Date(before.getTime() - 1), family.timezone).slice(0, 4)),
		thisYear - 1
	);
	const [oldest] = await db
		.select({ at: sql<Date | null>`min(coalesce(${photos.takenAt}, ${photos.createdAt}))` })
		.from(photos)
		.where(eq(photos.familyId, family.id));
	if (!oldest?.at) return;
	const first = Number(localDate(new Date(oldest.at), family.timezone).slice(0, 4));
	const done = await db
		.select({ year: yearReviews.year })
		.from(yearReviews)
		.where(eq(yearReviews.familyId, family.id));
	for (let y = first; y <= last; y++) {
		if (!done.some((d) => d.year === y)) await storeYear(family, y);
	}
}

/** Gespeicherte Jahre (neueste zuerst) */
export async function listYears(familyId: string) {
	return db
		.select({ year: yearReviews.year, stats: yearReviews.stats })
		.from(yearReviews)
		.where(eq(yearReviews.familyId, familyId))
		.orderBy(desc(yearReviews.year));
}

/** Stündlich: Silvester-Hinweis; am 1. Januar das alte Jahr festhalten */
export async function yearReviewTick(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(sql`${families.disabledAt} is null`);
	for (const f of list) {
		const day = localDate(now, f.timezone);
		const year = Number(day.slice(0, 4));
		if (day.endsWith('-01-01')) await storeYear(f, year - 1);
		if (!isReviewTime(day, hourIn(now, f.timezone))) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: f.id, key: `year-review:${year}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		notify(
			{ familyId: f.id },
			{
				kind: 'family',
				title: `Euer Jahr ${year}`,
				body: 'Der Jahresrückblick ist da – Termine, Aufgaben, Lieblingsessen und gemerkte Momente.',
				url: '/app/rueckblick',
				tag: 'year-review'
			}
		);
	}
}
