/** Fotokalender (ON-19): Kandidaten je Monat, Daumen und die Wahl der Eltern */
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { photoCalendar, photoVotes, photos, type Family } from './db/schema.js';
import { publish } from './events.js';
import { FormError } from './validation.js';
import { monthPhoto, type Candidate } from '#lib/photo-calendar.js';

const UUID = /^[0-9a-f-]{36}$/i;
export const MAX_CANDIDATES = 24;

function validMonth(year: number, month: number) {
	if (!Number.isInteger(year) || year < 2000 || year > 2100)
		throw new FormError('Ungültiges Jahr.');
	if (!Number.isInteger(month) || month < 1 || month > 12) throw new FormError('Ungültiger Monat.');
}

/** Fotos, die in diesem Kalendermonat (egal welches Jahr) entstanden sind – neueste zuerst */
export async function candidatesFor(
	family: Pick<Family, 'id' | 'timezone'>,
	month: number,
	memberId: string
): Promise<Candidate[]> {
	const at = sql`coalesce(${photos.takenAt}, ${photos.createdAt})`;
	const rows = await db
		.select({
			id: photos.id,
			takenAt: sql<string>`to_char(${at} at time zone ${family.timezone}, 'YYYY-MM-DD')`,
			votes: sql<number>`(select count(*)::int from ${photoVotes} v where v.photo_id = ${photos.id})`,
			mine: sql<boolean>`exists(select 1 from ${photoVotes} v where v.photo_id = ${photos.id} and v.member_id = ${memberId})`
		})
		.from(photos)
		.where(
			and(
				eq(photos.familyId, family.id),
				eq(photos.hidden, false),
				sql`cardinality(${photos.veto}) = 0`,
				sql`extract(month from ${at} at time zone ${family.timezone}) = ${month}`
			)
		)
		.orderBy(desc(at))
		.limit(MAX_CANDIDATES);
	return rows;
}

export async function chosenFor(familyId: string, year: number) {
	const rows = await db
		.select({ month: photoCalendar.month, photoId: photoCalendar.photoId })
		.from(photoCalendar)
		.where(and(eq(photoCalendar.familyId, familyId), eq(photoCalendar.year, year)));
	return Object.fromEntries(rows.map((r) => [r.month, r.photoId])) as Record<number, string>;
}

/** Je Monat das Foto, das ins Kalenderblatt kommt (festgelegt oder meiste Daumen) */
export async function calendarPhotos(
	family: Pick<Family, 'id' | 'timezone'>,
	year: number,
	memberId: string
) {
	const chosen = await chosenFor(family.id, year);
	const out: Record<number, string | null> = {};
	for (let m = 1; m <= 12; m++) {
		out[m] = monthPhoto(await candidatesFor(family, m, memberId), chosen[m] ?? null);
	}
	return out;
}

async function ownPhoto(familyId: string, photoId: string) {
	if (!UUID.test(photoId)) return null;
	const [p] = await db
		.select({ id: photos.id })
		.from(photos)
		.where(and(eq(photos.id, photoId), eq(photos.familyId, familyId)));
	return p ?? null;
}

/** Daumen hoch oder wieder weg */
export async function toggleVote(familyId: string, memberId: string, photoId: string) {
	const p = await ownPhoto(familyId, photoId);
	if (!p) throw new FormError('Foto nicht gefunden.');
	const gone = await db
		.delete(photoVotes)
		.where(and(eq(photoVotes.photoId, p.id), eq(photoVotes.memberId, memberId)))
		.returning();
	if (!gone.length) await db.insert(photoVotes).values({ photoId: p.id, memberId });
	publish(familyId, 'family');
	return !gone.length;
}

/** Eltern legen das Foto fest – es übersteht dann das automatische Aufräumen */
export async function choosePhoto(familyId: string, year: number, month: number, photoId: string) {
	validMonth(year, month);
	const p = await ownPhoto(familyId, photoId);
	if (!p) throw new FormError('Foto nicht gefunden.');
	await db
		.insert(photoCalendar)
		.values({ familyId, year, month, photoId: p.id })
		.onConflictDoUpdate({
			target: [photoCalendar.familyId, photoCalendar.year, photoCalendar.month],
			set: { photoId: p.id }
		});
	await db.update(photos).set({ keep: true }).where(eq(photos.id, p.id));
	publish(familyId, 'family');
}
