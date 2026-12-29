/**
 * Ältere Kinder (P18): Lernheft, Freunde mit Eltern-Kontakt, Verabredungen und Nachrichten von
 * Kind zu Kind. Was das Kind privat hält, sehen die Eltern nicht – und nichts davon landet am
 * Tablet oder im KI-Kontext.
 */
import { and, desc, eq, isNull, or } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	friends,
	kidMessages,
	learnEntries,
	members,
	playdates,
	type Family,
	type Member
} from './db/schema.js';
import { createEvent, ensureLocalCalendar } from './calendar.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { FormError, raw, str } from './validation.js';
import { isLearnKind } from '#lib/learn.js';
import { zonedToUtc } from '#lib/time.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

type Who = Pick<Member, 'id' | 'displayName' | 'role'>;

// ── Lernheft ────────────────────────────────────────────────────────────────

/** Eigene Einträge; Eltern zusätzlich, was ihre Kinder geteilt haben */
export async function learnFor(familyId: string, viewer: Who) {
	const rows = await db
		.select()
		.from(learnEntries)
		.where(
			and(
				eq(learnEntries.familyId, familyId),
				viewer.role === 'parent'
					? or(eq(learnEntries.memberId, viewer.id), eq(learnEntries.shared, true))
					: eq(learnEntries.memberId, viewer.id)
			)
		)
		.orderBy(desc(learnEntries.day), desc(learnEntries.createdAt));
	return {
		mine: rows.filter((r) => r.memberId === viewer.id),
		shared: rows.filter((r) => r.memberId !== viewer.id)
	};
}

export async function addLearn(family: Pick<Family, 'id' | 'timezone'>, who: Who, form: FormData) {
	const kind = raw(form, 'kind');
	if (!isLearnKind(kind)) throw new FormError('Bitte Note oder Lernnotiz wählen.', 'kind');
	const subject = str(form, 'subject', { label: 'Fach', max: 40 });
	const title = str(form, 'title', { label: 'Worum ging es?', max: 80 });
	const grade = kind === 'grade' ? str(form, 'grade', { label: 'Note', max: 12 }) : null;
	const day = raw(form, 'day') || todayFor(family);
	if (!DAY.test(day)) throw new FormError('Bitte ein gültiges Datum angeben.', 'day');
	const note = str(form, 'note', { label: 'Notiz', max: 1000, optional: true }) || null;
	await db.insert(learnEntries).values({
		familyId: family.id,
		memberId: who.id,
		kind,
		subject,
		title,
		grade,
		day,
		note,
		shared: raw(form, 'shared') === '1'
	});
}

/** Nur das Kind selbst teilt, nimmt zurück oder löscht */
export async function shareLearn(family: Pick<Family, 'id'>, who: Who, form: FormData) {
	const id = raw(form, 'id');
	if (!UUID.test(id)) throw new FormError('Eintrag nicht gefunden.');
	const shared = raw(form, 'shared') === '1';
	const [row] = await db
		.update(learnEntries)
		.set({ shared })
		.where(
			and(
				eq(learnEntries.id, id),
				eq(learnEntries.familyId, family.id),
				eq(learnEntries.memberId, who.id)
			)
		)
		.returning();
	if (!row) throw new FormError('Eintrag nicht gefunden.');
	if (shared && who.role === 'child') {
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'family',
				title: `📒 ${who.displayName} hat etwas aus dem Lernheft geteilt`,
				body: `${row.subject}: ${row.title}${row.grade ? ` – ${row.grade}` : ''}`,
				url: '/app/lernheft',
				tag: `learn-${row.id}`
			}
		);
	}
	return shared;
}

export async function deleteLearn(family: Pick<Family, 'id'>, who: Who, form: FormData) {
	const id = raw(form, 'id');
	if (!UUID.test(id)) return;
	await db
		.delete(learnEntries)
		.where(
			and(
				eq(learnEntries.id, id),
				eq(learnEntries.familyId, family.id),
				eq(learnEntries.memberId, who.id)
			)
		);
}

// ── Freunde und Verabredungen ───────────────────────────────────────────────

/** Für wen wird hier eingetragen? Kinder für sich, Eltern für ein Kind der Familie */
async function childFor(familyId: string, who: Who, form: FormData) {
	if (who.role === 'child') return who.id;
	const id = raw(form, 'memberId');
	if (!UUID.test(id)) throw new FormError('Bitte ein Kind wählen.', 'memberId');
	const [kid] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, id), eq(members.familyId, familyId), eq(members.role, 'child')));
	if (!kid) throw new FormError('Bitte ein Kind wählen.', 'memberId');
	return kid.id;
}

export async function listFriends(familyId: string, who: Who) {
	return db
		.select()
		.from(friends)
		.where(
			and(
				eq(friends.familyId, familyId),
				who.role === 'parent' ? undefined : eq(friends.memberId, who.id)
			)
		)
		.orderBy(friends.name);
}

export async function addFriend(family: Pick<Family, 'id'>, who: Who, form: FormData) {
	if (who.role === 'guest') throw new FormError('Das machen die Kinder oder Eltern.');
	const memberId = await childFor(family.id, who, form);
	await db.insert(friends).values({
		familyId: family.id,
		memberId,
		name: str(form, 'name', { label: 'Name', max: 60 }),
		parentName: str(form, 'parentName', { label: 'Eltern', max: 60, optional: true }) || null,
		parentPhone: str(form, 'parentPhone', { label: 'Telefon', max: 40, optional: true }) || null,
		notes: str(form, 'notes', { label: 'Notiz', max: 300, optional: true }) || null
	});
	publish(family.id, 'together');
}

export async function deleteFriend(family: Pick<Family, 'id'>, who: Who, form: FormData) {
	const id = raw(form, 'id');
	if (!UUID.test(id)) return;
	await db
		.delete(friends)
		.where(
			and(
				eq(friends.id, id),
				eq(friends.familyId, family.id),
				who.role === 'parent' ? undefined : eq(friends.memberId, who.id)
			)
		);
	publish(family.id, 'together');
}

export async function listPlaydates(familyId: string, who: Who, today: string) {
	const rows = await db
		.select({
			id: playdates.id,
			memberId: playdates.memberId,
			friend: friends.name,
			parentName: friends.parentName,
			parentPhone: friends.parentPhone,
			day: playdates.day,
			fromTime: playdates.fromTime,
			toTime: playdates.toTime,
			place: playdates.place,
			status: playdates.status
		})
		.from(playdates)
		.innerJoin(friends, eq(friends.id, playdates.friendId))
		.where(
			and(
				eq(playdates.familyId, familyId),
				who.role === 'parent' ? undefined : eq(playdates.memberId, who.id)
			)
		)
		.orderBy(playdates.day, playdates.fromTime);
	return rows.filter((r) => r.day >= today);
}

/** „Darf ich am Freitag zu Ella?“ – Eltern bekommen die Frage mit Ja/Nein */
export async function askPlaydate(
	family: Pick<Family, 'id' | 'timezone'>,
	who: Who,
	form: FormData
) {
	if (who.role === 'guest') throw new FormError('Das machen die Kinder oder Eltern.');
	const memberId = await childFor(family.id, who, form);
	const friendId = raw(form, 'friendId');
	if (!UUID.test(friendId)) throw new FormError('Bitte einen Freund wählen.', 'friendId');
	const [friend] = await db
		.select()
		.from(friends)
		.where(
			and(eq(friends.id, friendId), eq(friends.familyId, family.id), eq(friends.memberId, memberId))
		);
	if (!friend) throw new FormError('Bitte einen Freund wählen.', 'friendId');
	const day = raw(form, 'day');
	if (!DAY.test(day) || day < todayFor(family)) {
		throw new FormError('Bitte einen Tag ab heute wählen.', 'day');
	}
	const fromTime = raw(form, 'fromTime');
	const toTime = raw(form, 'toTime');
	if (!TIME.test(fromTime) || !TIME.test(toTime) || toTime <= fromTime) {
		throw new FormError('Bitte „von“ und „bis“ angeben (bis nach von).', 'fromTime');
	}
	const place = raw(form, 'place') === 'there' ? 'there' : 'here';
	const [row] = await db
		.insert(playdates)
		.values({ familyId: family.id, memberId, friendId, day, fromTime, toTime, place })
		.returning();
	// Fragen Eltern selbst für ihr Kind, ist das schon die Zusage
	if (who.role === 'parent') return decidePlaydateRow(family, who, row.id, true);
	const [kid] = await db.select().from(members).where(eq(members.id, memberId));
	notify(
		{ familyId: family.id, onlyParents: true },
		{
			kind: 'family',
			title: `🤝 ${kid?.displayName ?? 'Ein Kind'} möchte sich verabreden`,
			body: `${place === 'there' ? `Zu ${friend.name}` : `${friend.name} kommt zu uns`} – ${day.slice(8, 10)}.${day.slice(5, 7)}. von ${fromTime} bis ${toTime}`,
			url: '/app/freunde',
			tag: `playdate-${row.id}`,
			actions: [
				{
					action: 'yes',
					title: 'Ja',
					post: '/app/freunde?/decide',
					fields: { id: row.id, ok: '1' }
				},
				{
					action: 'no',
					title: 'Nein',
					post: '/app/freunde?/decide',
					fields: { id: row.id, ok: '0' }
				}
			]
		}
	);
	publish(family.id, 'together');
	return 'asked' as const;
}

async function decidePlaydateRow(
	family: Pick<Family, 'id' | 'timezone'>,
	parent: Who,
	id: string,
	ok: boolean
) {
	const [row] = await db
		.update(playdates)
		.set({ status: ok ? 'yes' : 'no', decidedBy: parent.id })
		.where(and(eq(playdates.id, id), eq(playdates.familyId, family.id)))
		.returning();
	if (!row) throw new FormError('Verabredung nicht gefunden.');
	const [friend] = await db.select().from(friends).where(eq(friends.id, row.friendId));
	if (ok) {
		const cal = await ensureLocalCalendar(family.id);
		const event = await createEvent(family, {
			calendarId: cal.id,
			title:
				row.place === 'there'
					? `Bei ${friend?.name ?? 'Freund'}`
					: `${friend?.name ?? 'Besuch'} kommt zum Spielen`,
			location: null,
			description: friend?.parentPhone
				? `Eltern: ${friend.parentName ?? ''} ${friend.parentPhone}`.trim()
				: null,
			allDay: false,
			startDate: null,
			endDate: null,
			startAt: zonedToUtc(row.day, row.fromTime, family.timezone),
			endAt: zonedToUtc(row.day, row.toTime, family.timezone),
			memberIds: [row.memberId]
		});
		await db.update(playdates).set({ eventId: event.id }).where(eq(playdates.id, row.id));
	}
	notify(
		{ familyId: family.id, memberIds: [row.memberId] },
		{
			kind: 'family',
			title: ok
				? `👍 Verabredung mit ${friend?.name} klappt`
				: `Verabredung mit ${friend?.name}: diesmal nicht`,
			body: ok ? 'Steht im Kalender.' : `${parent.displayName} hat nein gesagt – frag gern nach.`,
			url: '/app/freunde',
			tag: `playdate-${row.id}`
		}
	);
	publish(family.id, 'together');
	return ok ? ('yes' as const) : ('no' as const);
}

export async function decidePlaydate(
	family: Pick<Family, 'id' | 'timezone'>,
	parent: Who,
	form: FormData
) {
	if (parent.role !== 'parent') throw new FormError('Das entscheiden die Eltern.');
	const id = raw(form, 'id');
	if (!UUID.test(id)) throw new FormError('Verabredung nicht gefunden.');
	return decidePlaydateRow(family, parent, id, raw(form, 'ok') === '1');
}

// ── Nachricht von Kind zu Kind ──────────────────────────────────────────────

export async function kidInbox(familyId: string, who: Who) {
	const rows = await db
		.select()
		.from(kidMessages)
		.where(
			and(
				eq(kidMessages.familyId, familyId),
				or(eq(kidMessages.toMemberId, who.id), eq(kidMessages.fromMemberId, who.id))
			)
		)
		.orderBy(desc(kidMessages.createdAt))
		.limit(50);
	return rows;
}

export async function sendKidMessage(family: Pick<Family, 'id'>, who: Who, form: FormData) {
	if (who.role !== 'child') throw new FormError('Nachrichten von Kind zu Kind schreiben Kinder.');
	const to = raw(form, 'to');
	if (!UUID.test(to) || to === who.id) throw new FormError('An wen?', 'to');
	const [kid] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, to), eq(members.familyId, family.id), eq(members.role, 'child')));
	if (!kid) throw new FormError('An wen?', 'to');
	const text = str(form, 'text', { label: 'Nachricht', max: 300 });
	await db
		.insert(kidMessages)
		.values({ familyId: family.id, fromMemberId: who.id, toMemberId: kid.id, text });
	notify(
		{ familyId: family.id, memberIds: [kid.id] },
		{
			kind: 'family',
			title: `💬 Nachricht von ${who.displayName}`,
			body: text,
			url: '/app/ich',
			tag: `kidmsg-${who.id}`
		}
	);
	publish(family.id, 'together');
}

export async function markKidMessagesRead(familyId: string, who: Who) {
	await db
		.update(kidMessages)
		.set({ readAt: new Date() })
		.where(
			and(
				eq(kidMessages.familyId, familyId),
				eq(kidMessages.toMemberId, who.id),
				isNull(kidMessages.readAt)
			)
		);
}
