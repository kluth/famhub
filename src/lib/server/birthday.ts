/**
 * Geburtstag (P11): Wünsche als bekommen markieren, Danke-Liste als Kinderaufgabe,
 * Glückwünsche (auch über den Wunschzettel-Link) und die Szene am Tablet.
 */
import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	birthdayGreetings,
	families,
	members,
	photos,
	wishes,
	type Family,
	type Member
} from './db/schema.js';
import { todayFor } from './today.js';
import { FormError } from './validation.js';
import { publish } from './events.js';
import { createChore } from './chores.js';
import { listFamilyMembers } from './families.js';
import { isBirthday } from '#lib/greeting.js';
import { nextOccurrence } from '#lib/special-days.js';
import {
	GREETING_MAX,
	GREETING_NAME_MAX,
	SCENE_PHOTOS,
	ageOn,
	ageWindow,
	thanksChoreTitle,
	thanksList
} from '#lib/birthday.js';

const UUID = /^[0-9a-f-]{36}$/i;
/** Je Geburtstag höchstens so viele Glückwünsche (gegen Fluten über den Link) */
const MAX_GREETINGS = 40;

async function wishOf(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [w] = await db
		.select()
		.from(wishes)
		.where(and(eq(wishes.id, id), eq(wishes.familyId, familyId)));
	return w ?? null;
}

const mayManage = (w: { memberId: string }, by: Member) =>
	w.memberId === by.id || by.role === 'parent';

/**
 * „Bekommen ✓ von …“ – ohne Namen nimmt FamHub, wer den Wunsch reserviert hat.
 * Nochmal tippen nimmt es zurück.
 */
export async function markReceived(familyId: string, id: string, by: Member, from: string) {
	const w = await wishOf(familyId, id);
	if (!w || !mayManage(w, by)) throw new FormError('Wunsch nicht gefunden.');
	if (w.receivedAt) {
		await db
			.update(wishes)
			.set({ receivedAt: null, receivedFrom: null, thankedAt: null })
			.where(eq(wishes.id, w.id));
		publish(familyId, 'together');
		return false;
	}
	let name = from.trim().slice(0, GREETING_NAME_MAX) || w.reservedName;
	if (!name && w.reservedBy) {
		const [m] = await db
			.select({ name: members.displayName })
			.from(members)
			.where(eq(members.id, w.reservedBy));
		name = m?.name ?? null;
	}
	await db
		.update(wishes)
		.set({ receivedAt: new Date(), receivedFrom: name || null, favorite: false })
		.where(eq(wishes.id, w.id));
	publish(familyId, 'together');
	return true;
}

export async function toggleThanked(familyId: string, id: string, by: Member) {
	const w = await wishOf(familyId, id);
	if (!w || !mayManage(w, by) || !w.receivedAt) throw new FormError('Wunsch nicht gefunden.');
	await db
		.update(wishes)
		.set({ thankedAt: w.thankedAt ? null : new Date() })
		.where(eq(wishes.id, w.id));
	publish(familyId, 'together');
}

/** Danke-Liste als einmalige Aufgabe fürs Kind (Eltern) */
export async function thanksChore(familyId: string, memberId: string, by: Member, today: string) {
	if (by.role !== 'parent') throw new FormError('Das legen Eltern an.');
	if (!UUID.test(memberId)) throw new FormError('Person nicht gefunden.');
	const list = await db
		.select()
		.from(wishes)
		.where(and(eq(wishes.familyId, familyId), eq(wishes.memberId, memberId)));
	const open = thanksList(list);
	if (!open.length) throw new FormError('Niemandem mehr zu danken – alles erledigt.');
	const title = thanksChoreTitle(open);
	await createChore(
		familyId,
		{
			title,
			icon: '💌',
			points: 5,
			recurrence: 'once',
			weekdays: [],
			assignment: 'each',
			assigneeIds: [memberId],
			habit: false,
			everyDays: null,
			anchor: null,
			months: [],
			until: null,
			skipRain: false,
			project: null,
			proof: 'none',
			spotCheck: 0
		},
		today
	);
	return title;
}

/** Zu welchem Geburtstag ein Glückwunsch gehört: heute oder der nächste */
function greetingYear(birthday: string | null, today: string) {
	const next = birthday ? nextOccurrence({ date: birthday, kind: 'birthday' }, today) : null;
	return next ? Number(next.slice(0, 4)) : null;
}

export async function addGreeting(opts: {
	family: Pick<Family, 'id'>;
	member: Pick<Member, 'id' | 'birthday'>;
	fromName: string;
	fromMemberId: string | null;
	text: string;
	today: string;
}) {
	const year = greetingYear(opts.member.birthday, opts.today);
	if (!year) throw new FormError('Für diese Person ist kein Geburtstag eingetragen.');
	const text = opts.text.trim().slice(0, GREETING_MAX);
	const fromName = opts.fromName.trim().slice(0, GREETING_NAME_MAX);
	if (!text) throw new FormError('Bitte einen Glückwunsch schreiben.', 'text');
	if (!fromName) throw new FormError('Bitte deinen Namen angeben.', 'fromName');
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(birthdayGreetings)
		.where(and(eq(birthdayGreetings.memberId, opts.member.id), eq(birthdayGreetings.year, year)));
	if (n >= MAX_GREETINGS) throw new FormError('Es sind schon sehr viele Glückwünsche da.');
	await db.insert(birthdayGreetings).values({
		familyId: opts.family.id,
		memberId: opts.member.id,
		year,
		fromName,
		fromMemberId: opts.fromMemberId,
		text
	});
	publish(opts.family.id, 'together');
	return year;
}

/** Glückwünsche zum kommenden (oder heutigen) Geburtstag – nur für Eltern sichtbar vorab */
export async function upcomingGreetings(
	familyId: string,
	member: Pick<Member, 'id' | 'birthday'>,
	today: string
) {
	const year = greetingYear(member.birthday, today);
	if (!year) return [];
	return db
		.select({
			id: birthdayGreetings.id,
			fromName: birthdayGreetings.fromName,
			text: birthdayGreetings.text
		})
		.from(birthdayGreetings)
		.where(
			and(
				eq(birthdayGreetings.familyId, familyId),
				eq(birthdayGreetings.memberId, member.id),
				eq(birthdayGreetings.year, year)
			)
		)
		.orderBy(asc(birthdayGreetings.createdAt));
}

export async function removeGreeting(familyId: string, id: string, by: Member) {
	if (by.role !== 'parent' || !UUID.test(id)) return;
	await db
		.delete(birthdayGreetings)
		.where(and(eq(birthdayGreetings.id, id), eq(birthdayGreetings.familyId, familyId)));
	publish(familyId, 'together');
}

/** Wer heute Geburtstag hat – mit Fotos aus dem letzten Lebensjahr und Glückwünschen */
export async function birthdayScene(family: Pick<Family, 'id' | 'timezone'>, today: string) {
	const people = (await listFamilyMembers(family.id)).filter(
		(m) => m.birthday && isBirthday(m.birthday, today)
	);
	const photoDay = sql<string>`to_char(coalesce(${photos.takenAt}, ${photos.createdAt}) at time zone ${family.timezone}, 'YYYY-MM-DD')`;
	const year = Number(today.slice(0, 4));
	return Promise.all(
		people.map(async (m) => {
			const age = ageOn(m.birthday, today);
			const window = age !== null && age > 0 ? ageWindow(m.birthday!, age - 1) : null;
			const [pics, greetings] = await Promise.all([
				window
					? db
							.select({ id: photos.id })
							.from(photos)
							.where(
								and(
									eq(photos.familyId, family.id),
									eq(photos.hidden, false),
									sql`cardinality(${photos.veto}) = 0`,
									sql`${m.id} = any(${photos.people})`,
									gte(photoDay, window[0]),
									lte(photoDay, window[1])
								)
							)
							.orderBy(desc(photoDay))
							.limit(SCENE_PHOTOS)
					: Promise.resolve([]),
				db
					.select({
						id: birthdayGreetings.id,
						fromName: birthdayGreetings.fromName,
						text: birthdayGreetings.text
					})
					.from(birthdayGreetings)
					.where(
						and(
							eq(birthdayGreetings.familyId, family.id),
							eq(birthdayGreetings.memberId, m.id),
							eq(birthdayGreetings.year, year)
						)
					)
					.orderBy(asc(birthdayGreetings.createdAt))
			]);
			return {
				id: m.id,
				name: m.displayName,
				avatar: m.avatar,
				color: m.color,
				age,
				photoAge: window ? age! - 1 : null,
				photos: pics.map((p) => p.id),
				greetings
			};
		})
	);
}

/** Glückwunsch über den Wunschzettel-Link (Verwandte ohne Konto) */
export async function greetByToken(token: string, fromName: string, text: string) {
	if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) throw new FormError('Nicht gefunden.');
	const [row] = await db
		.select({ member: members, timezone: families.timezone })
		.from(members)
		.innerJoin(families, eq(families.id, members.familyId))
		.where(eq(members.wishToken, token));
	if (!row) throw new FormError('Nicht gefunden.');
	return addGreeting({
		family: { id: row.member.familyId },
		member: row.member,
		fromName,
		fromMemberId: null,
		text,
		today: todayFor({ timezone: row.timezone })
	});
}
