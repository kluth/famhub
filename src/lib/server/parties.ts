/** Fest-Planer (P11) – Feste, Gäste, Zusage-Links, Einkaufsliste und das Aufräumen danach */
import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq, gte, isNull, lt } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, parties, partyGuests, type Family, type Member } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { FormError, raw, str } from './validation.js';
import { addItem, createList } from './shopping.js';
import { addDays } from '#lib/chores/schedule.js';
import { isValidDate } from '#lib/special-days.js';
import { dayLabel } from '#lib/knowledge.js';
import { todayFor } from './today.js';
import {
	favorsCount,
	GUEST_FIELD_MAX,
	isRsvp,
	MAX_GUESTS,
	PARTY_CLEANUP_DAYS,
	partySpeech,
	rsvpNotice
} from '#lib/party.js';

const UUID = /^[0-9a-f-]{36}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const TOKEN = /^[A-Za-z0-9_-]{20,40}$/;

function time(form: FormData, name: string): string | null {
	const v = raw(form, name).trim();
	if (!v) return null;
	if (!TIME.test(v)) throw new FormError('Bitte die Uhrzeit als HH:MM angeben.', name);
	return v;
}
const opt = (form: FormData, name: string, label: string, max = GUEST_FIELD_MAX) =>
	str(form, name, { label, max, optional: true }) || null;

export function listParties(familyId: string) {
	return db.select().from(parties).where(eq(parties.familyId, familyId)).orderBy(desc(parties.day));
}

export async function getParty(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [party] = await db
		.select()
		.from(parties)
		.where(and(eq(parties.id, id), eq(parties.familyId, familyId)));
	if (!party) return null;
	const guests = await db
		.select()
		.from(partyGuests)
		.where(eq(partyGuests.partyId, id))
		.orderBy(asc(partyGuests.createdAt));
	return { party, guests };
}

export function parsePartyForm(form: FormData, members: Pick<Member, 'id'>[]) {
	const day = raw(form, 'day');
	if (!isValidDate(day)) throw new FormError('Bitte ein Datum wählen.', 'day');
	const forId = raw(form, 'forMemberId');
	return {
		title: str(form, 'title', { label: 'Titel', max: 80 }),
		day,
		startTime: time(form, 'startTime'),
		endTime: time(form, 'endTime'),
		place: opt(form, 'place', 'Ort'),
		schedule: str(form, 'schedule', { label: 'Ablauf', max: 2000, optional: true }),
		favors: opt(form, 'favors', 'Mitgebsel', 300),
		note: opt(form, 'note', 'Notiz', 1000),
		forMemberId: members.some((m) => m.id === forId) ? forId : null
	};
}

export async function saveParty(
	familyId: string,
	id: string | null,
	values: ReturnType<typeof parsePartyForm>,
	by: Member
) {
	if (id) {
		const [row] = await db
			.update(parties)
			.set(values)
			.where(and(eq(parties.id, id), eq(parties.familyId, familyId)))
			.returning({ id: parties.id });
		if (!row) throw new FormError('Fest nicht gefunden.');
		publish(familyId, 'family');
		return row.id;
	}
	const [row] = await db
		.insert(parties)
		.values({ familyId, ...values, createdBy: by.id })
		.returning({ id: parties.id });
	publish(familyId, 'family');
	return row.id;
}

export async function deleteParty(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	// Fristen der Vorbestellungen hängen nicht am Fest – vorher mitlöschen
	const { dropPreOrderDeadlines } = await import('./feast.js');
	await dropPreOrderDeadlines(familyId, id);
	await db.delete(parties).where(and(eq(parties.id, id), eq(parties.familyId, familyId)));
	publish(familyId, 'family');
}

export async function addGuests(familyId: string, partyId: string, text: string) {
	const found = await getParty(familyId, partyId);
	if (!found) throw new FormError('Fest nicht gefunden.');
	if (found.party.cleanedAt)
		throw new FormError('Die Gastdaten dieses Festes sind schon gelöscht.');
	const names = [
		...new Set(
			text
				.split(/[\n,;]/)
				.map((n) => n.trim().slice(0, 60))
				.filter(Boolean)
		)
	].filter(
		(n) =>
			!found.guests.some((g) => g.name.toLocaleLowerCase('de-DE') === n.toLocaleLowerCase('de-DE'))
	);
	if (!names.length) throw new FormError('Bitte mindestens einen neuen Namen eingeben.', 'names');
	if (found.guests.length + names.length > MAX_GUESTS)
		throw new FormError(`Höchstens ${MAX_GUESTS} Gäste.`, 'names');
	await db.insert(partyGuests).values(
		names.map((name) => ({
			partyId,
			familyId,
			name,
			token: randomBytes(18).toString('base64url')
		}))
	);
	publish(familyId, 'family');
	return names.length;
}

/** Gast bearbeiten (Eltern in der App) */
export async function updateGuest(familyId: string, form: FormData) {
	const id = raw(form, 'guestId');
	if (!UUID.test(id)) throw new FormError('Gast nicht gefunden.');
	const rsvp = raw(form, 'rsvp');
	const [row] = await db
		.update(partyGuests)
		.set({
			rsvp: isRsvp(rsvp) ? rsvp : 'open',
			allergies: opt(form, 'allergies', 'Allergien'),
			pickupBy: opt(form, 'pickupBy', 'Abholer'),
			pickupAt: time(form, 'pickupAt'),
			ride: opt(form, 'ride', 'Fahrdienst'),
			contact: opt(form, 'contact', 'Kontakt'),
			note: opt(form, 'note', 'Notiz')
		})
		.where(and(eq(partyGuests.id, id), eq(partyGuests.familyId, familyId)))
		.returning({ name: partyGuests.name });
	if (!row) throw new FormError('Gast nicht gefunden.');
	publish(familyId, 'family');
	return row.name;
}

export async function removeGuest(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(partyGuests)
		.where(and(eq(partyGuests.id, id), eq(partyGuests.familyId, familyId)));
	publish(familyId, 'family');
}

/** Eigene Einkaufsliste fürs Fest, mit den Mitgebseln in passender Zahl */
export async function partyList(familyId: string, partyId: string, by: Member) {
	const found = await getParty(familyId, partyId);
	if (!found) throw new FormError('Fest nicht gefunden.');
	if (found.party.listId) return found.party.listId;
	const list = await createList(familyId, found.party.title.slice(0, 40), '🎉');
	if (found.party.favors) {
		await addItem({
			familyId,
			listId: list.id,
			input: `${favorsCount(found.guests)} ${found.party.favors}`.slice(0, 100),
			memberId: by.id
		});
	}
	await db.update(parties).set({ listId: list.id }).where(eq(parties.id, partyId));
	publish(familyId, 'family');
	return list.id;
}

// --- Zusage-Link (Eltern des Gastes, ohne Konto) --------------------------------

export async function guestByToken(token: string) {
	if (!TOKEN.test(token)) return null;
	const [row] = await db
		.select({ guest: partyGuests, party: parties, family: families })
		.from(partyGuests)
		.innerJoin(parties, eq(parties.id, partyGuests.partyId))
		.innerJoin(families, eq(families.id, partyGuests.familyId))
		.where(eq(partyGuests.token, token));
	if (!row || row.party.cleanedAt) return null;
	// Nach dem Fest ist der Link zu
	if (todayFor(row.family) > row.party.day) return null;
	return row;
}

export async function answerInvite(token: string, form: FormData) {
	const found = await guestByToken(token);
	if (!found) throw new FormError('Diesen Link gibt es nicht (mehr).');
	const rsvp = raw(form, 'rsvp');
	if (!isRsvp(rsvp) || rsvp === 'open') throw new FormError('Bitte zu- oder absagen.', 'rsvp');
	const yes = rsvp !== 'no';
	await db
		.update(partyGuests)
		.set({
			rsvp,
			allergies: yes ? opt(form, 'allergies', 'Allergien') : null,
			pickupBy: yes ? opt(form, 'pickupBy', 'Abholer') : null,
			pickupAt: yes ? time(form, 'pickupAt') : null,
			contact: opt(form, 'contact', 'Telefon'),
			note: opt(form, 'note', 'Nachricht', 300),
			answeredAt: new Date()
		})
		.where(eq(partyGuests.id, found.guest.id));
	publish(found.family.id, 'family');
	notify(
		{ familyId: found.family.id, onlyParents: true },
		{
			kind: 'orga',
			title: '🎉 Antwort auf die Einladung',
			body: rsvpNotice(found.guest.name, rsvp, found.party.title),
			url: `/app/feste/${found.party.id}`,
			tag: `party-${found.party.id}`
		}
	);
	return rsvp;
}

// --- Sprache und Aufräumen ------------------------------------------------------

/** „Wer kommt zum Geburtstag?“ – das nächste Fest ab heute */
export async function partyVoice(family: Pick<Family, 'id' | 'timezone'>) {
	const today = todayFor(family);
	const [next] = await db
		.select()
		.from(parties)
		.where(and(eq(parties.familyId, family.id), gte(parties.day, today), isNull(parties.cleanedAt)))
		.orderBy(asc(parties.day))
		.limit(1);
	if (!next) return 'Gerade ist kein Fest geplant. Feste legst du in der App unter „Feste“ an.';
	const guests = await db.select().from(partyGuests).where(eq(partyGuests.partyId, next.id));
	return partySpeech(next.title, dayLabel(next.day, today).replace(/ \(.*\)$/, ''), guests);
}

/** Eine Woche nach dem Fest: Namen, Allergien, Abholer und Telefon löschen */
export async function cleanupParties(now = new Date()) {
	const cutoff = addDays(now.toISOString().slice(0, 10), -PARTY_CLEANUP_DAYS);
	const due = await db
		.select({ id: parties.id, familyId: parties.familyId })
		.from(parties)
		.where(and(lt(parties.day, cutoff), isNull(parties.cleanedAt)));
	for (const p of due) await purgeGuests(p.familyId, p.id);
	return due.length;
}

export async function purgeGuests(familyId: string, partyId: string) {
	const guests = await db
		.select({ rsvp: partyGuests.rsvp })
		.from(partyGuests)
		.where(and(eq(partyGuests.partyId, partyId), eq(partyGuests.familyId, familyId)));
	await db.delete(partyGuests).where(eq(partyGuests.partyId, partyId));
	await db
		.update(parties)
		.set({ cleanedAt: new Date(), guestCount: guests.filter((g) => g.rsvp === 'yes').length })
		.where(and(eq(parties.id, partyId), eq(parties.familyId, familyId)));
	publish(familyId, 'family');
}
