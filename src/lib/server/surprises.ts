import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	adventDoors,
	eggSpots,
	giftPlans,
	members,
	treasureHunts,
	wichtelRounds,
	wishes,
	type Member
} from './db/schema.js';
import { publish } from './events.js';
import { FormError, optionalNumber, raw, str } from './validation.js';
import { drawWichtel, huntAnswerMatches, isGiftStatus } from '#lib/surprises.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (form: FormData, name = 'id') => {
	const value = raw(form, name);
	if (!UUID.test(value)) throw new FormError('Nicht gefunden.');
	return value;
};
const cents = (form: FormData, name: string, label: string) => {
	const euros = optionalNumber(form, name, { label, min: 0, max: 100_000 });
	return euros === null ? null : Math.round(euros * 100);
};

/* ---------- Geschenk-Planer ---------- */

export async function listGifts(familyId: string) {
	return db
		.select()
		.from(giftPlans)
		.where(eq(giftPlans.familyId, familyId))
		.orderBy(asc(giftPlans.status), desc(giftPlans.createdAt));
}

export async function addGift(familyId: string, by: Member, form: FormData, people: Member[]) {
	const title = str(form, 'title', { label: 'Geschenk', max: 120 });
	const forValue = raw(form, 'for');
	const forMember = people.find((p) => p.id === forValue) ?? null;
	const forName = forMember ? null : str(form, 'forName', { label: 'Für wen', max: 60 });
	await db.insert(giftPlans).values({
		familyId,
		forMemberId: forMember?.id ?? null,
		forName,
		occasion: str(form, 'occasion', { label: 'Anlass', max: 60, optional: true }),
		title,
		budgetCents: cents(form, 'budget', 'Budget'),
		createdBy: by.id
	});
	publish(familyId, 'gifts');
}

export async function updateGift(familyId: string, form: FormData) {
	const status = raw(form, 'status');
	if (!isGiftStatus(status)) throw new FormError('Unbekannter Stand.');
	const hiddenAt =
		status === 'versteckt' ? str(form, 'hiddenAt', { label: 'Versteck', max: 120 }) : null;
	await db
		.update(giftPlans)
		.set({ status, hiddenAt, priceCents: cents(form, 'price', 'Preis') })
		.where(and(eq(giftPlans.id, id(form)), eq(giftPlans.familyId, familyId)));
	publish(familyId, 'gifts');
}

export async function removeGift(familyId: string, form: FormData) {
	await db
		.delete(giftPlans)
		.where(and(eq(giftPlans.id, id(form)), eq(giftPlans.familyId, familyId)));
	publish(familyId, 'gifts');
}

/* ---------- Adventskalender ---------- */

export async function listAdvent(familyId: string, year: number) {
	return db
		.select()
		.from(adventDoors)
		.where(and(eq(adventDoors.familyId, familyId), eq(adventDoors.year, year)))
		.orderBy(asc(adventDoors.day));
}

export async function saveAdventDoor(familyId: string, year: number, form: FormData) {
	const memberId = id(form, 'memberId');
	const day = optionalNumber(form, 'day', { label: 'Tag', min: 1, max: 24 });
	if (day === null) throw new FormError('Welches Türchen?', 'day');
	const [child] = await db
		.select()
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	if (!child) throw new FormError('Kind nicht gefunden.');
	const text = str(form, 'text', { label: 'Inhalt', max: 300 });
	await db
		.insert(adventDoors)
		.values({ familyId, memberId, year, day, text })
		.onConflictDoUpdate({
			target: [adventDoors.memberId, adventDoors.year, adventDoors.day],
			set: { text }
		});
	publish(familyId, 'gifts');
}

/** Türchen von heute öffnen – nur für das Kind selbst. Liefert den Inhalt oder null. */
export async function openAdventDoor(
	familyId: string,
	memberId: string,
	year: number,
	day: number
) {
	const [door] = await db
		.select()
		.from(adventDoors)
		.where(
			and(
				eq(adventDoors.familyId, familyId),
				eq(adventDoors.memberId, memberId),
				eq(adventDoors.year, year),
				eq(adventDoors.day, day)
			)
		);
	if (!door) return null;
	if (!door.openedAt) {
		await db.update(adventDoors).set({ openedAt: new Date() }).where(eq(adventDoors.id, door.id));
		publish(familyId, 'gifts');
	}
	return door.text;
}

/* ---------- Ostereier ---------- */

export async function listEggs(familyId: string, year: number) {
	return db
		.select()
		.from(eggSpots)
		.where(and(eq(eggSpots.familyId, familyId), eq(eggSpots.year, year)))
		.orderBy(asc(eggSpots.createdAt));
}

export async function addEgg(familyId: string, year: number, form: FormData) {
	const spot = str(form, 'spot', { label: 'Versteck', max: 120 });
	await db.insert(eggSpots).values({ familyId, year, spot });
	publish(familyId, 'gifts');
}

export async function toggleEgg(familyId: string, form: FormData) {
	await db
		.update(eggSpots)
		.set({ foundAt: raw(form, 'found') === 'true' ? new Date() : null })
		.where(and(eq(eggSpots.id, id(form)), eq(eggSpots.familyId, familyId)));
	publish(familyId, 'gifts');
}

/** Wie viele Eier liegen noch? (für das Tablet, ohne Verstecke zu verraten) */
export async function eggsLeft(familyId: string, year: number) {
	const rows = await db
		.select({ id: eggSpots.id })
		.from(eggSpots)
		.where(and(eq(eggSpots.familyId, familyId), eq(eggSpots.year, year), isNull(eggSpots.foundAt)));
	return rows.length;
}

/* ---------- Wichteln ---------- */

export async function latestWichtel(familyId: string) {
	const [round] = await db
		.select()
		.from(wichtelRounds)
		.where(eq(wichtelRounds.familyId, familyId))
		.orderBy(desc(wichtelRounds.createdAt))
		.limit(1);
	return round ?? null;
}

export async function startWichtel(familyId: string, form: FormData, people: Member[]) {
	const chosen = form.getAll('members').map(String);
	const ids = people.filter((p) => chosen.includes(p.id)).map((p) => p.id);
	if (ids.length < 3) throw new FormError('Zum Wichteln braucht es mindestens drei Personen.');
	await db.insert(wichtelRounds).values({
		familyId,
		title: str(form, 'title', { label: 'Name', max: 60, optional: true }) || 'Wichteln',
		budgetCents: cents(form, 'budget', 'Budget'),
		pairs: drawWichtel(ids)
	});
	publish(familyId, 'gifts');
}

/* ---------- Schatzsuche ---------- */

export async function listHunts(familyId: string) {
	return db
		.select()
		.from(treasureHunts)
		.where(eq(treasureHunts.familyId, familyId))
		.orderBy(desc(treasureHunts.createdAt));
}

export async function addHunt(familyId: string, form: FormData) {
	const clues = form.getAll('clue').map((v) => (typeof v === 'string' ? v.trim() : ''));
	const answers = form.getAll('answer').map((v) => (typeof v === 'string' ? v.trim() : ''));
	const steps = clues
		.map((clue, i) => ({ clue: clue.slice(0, 300), answer: (answers[i] ?? '').slice(0, 40) }))
		.filter((s) => s.clue);
	if (steps.length === 0) throw new FormError('Mindestens ein Hinweis.');
	if (steps.slice(0, -1).some((s) => !s.answer)) {
		throw new FormError('Jeder Hinweis außer dem letzten braucht ein Lösungswort.');
	}
	await db.insert(treasureHunts).values({
		familyId,
		title: str(form, 'title', { label: 'Name', max: 60, optional: true }) || 'Schatzsuche',
		steps
	});
	publish(familyId, 'gifts');
}

/** Starten (alle anderen enden), zurücksetzen oder beenden */
export async function setHunt(familyId: string, form: FormData) {
	const huntId = id(form);
	const active = raw(form, 'active') === 'true';
	if (active) {
		await db
			.update(treasureHunts)
			.set({ active: false })
			.where(eq(treasureHunts.familyId, familyId));
	}
	await db
		.update(treasureHunts)
		.set({ active, solved: 0 })
		.where(and(eq(treasureHunts.id, huntId), eq(treasureHunts.familyId, familyId)));
	publish(familyId, 'gifts');
}

export async function activeHunt(familyId: string) {
	const [hunt] = await db
		.select()
		.from(treasureHunts)
		.where(and(eq(treasureHunts.familyId, familyId), eq(treasureHunts.active, true)))
		.limit(1);
	return hunt ?? null;
}

/**
 * Am Tablet: ohne Lösungswort den aktuellen Hinweis vorlesen, mit dem richtigen Wort den
 * nächsten. Nach dem letzten: gefunden.
 */
export async function huntTurn(familyId: string, said: string | null) {
	const hunt = await activeHunt(familyId);
	if (!hunt) return null;
	const current = hunt.steps[hunt.solved];
	if (!current) return { say: 'Der Schatz ist schon gefunden!', done: true };
	if (said !== null && current.answer && huntAnswerMatches(said, current.answer)) {
		const solved = hunt.solved + 1;
		const next = hunt.steps[solved];
		await db
			.update(treasureHunts)
			.set({ solved, active: !!next })
			.where(eq(treasureHunts.id, hunt.id));
		publish(familyId, 'gifts');
		return next
			? { say: `Richtig! Nächster Hinweis: ${next.clue}`, done: false }
			: { say: 'Richtig! Ihr habt den Schatz gefunden!', done: true };
	}
	if (said !== null)
		return { say: `Das ist es noch nicht. Der Hinweis: ${current.clue}`, done: false };
	return { say: `Hinweis ${hunt.solved + 1}: ${current.clue}`, done: false };
}

/* ---------- Wunschzettel-Link ---------- */

/** Link für Verwandte ohne Konto erzeugen (oder neu erzeugen: der alte gilt dann nicht mehr) */
export async function newWishLink(familyId: string, memberId: string) {
	const token = randomBytes(18).toString('base64url');
	const updated = await db
		.update(members)
		.set({ wishToken: token })
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)))
		.returning({ id: members.id });
	if (!updated.length) throw new FormError('Person nicht gefunden.');
	return token;
}

export async function stopWishLink(familyId: string, memberId: string) {
	await db
		.update(members)
		.set({ wishToken: null })
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
}

export async function wishListByToken(token: string) {
	if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
	const [owner] = await db.select().from(members).where(eq(members.wishToken, token));
	if (!owner) return null;
	const list = await db
		.select()
		.from(wishes)
		.where(and(eq(wishes.familyId, owner.familyId), eq(wishes.memberId, owner.id)))
		.orderBy(desc(wishes.favorite), asc(wishes.createdAt));
	return { owner, wishes: list };
}

/** Reservieren über den Link: nur freie Wünsche, mit dem angegebenen Namen */
export async function reserveByToken(token: string, wishId: string, name: string) {
	const list = await wishListByToken(token);
	if (!list || !UUID.test(wishId)) throw new FormError('Nicht gefunden.');
	const wish = list.wishes.find((w) => w.id === wishId);
	if (!wish) throw new FormError('Nicht gefunden.');
	if (wish.reservedBy || wish.reservedName) throw new FormError('Das hat schon jemand reserviert.');
	await db
		.update(wishes)
		.set({ reservedName: name, reservedAt: new Date() })
		.where(and(eq(wishes.id, wish.id), isNull(wishes.reservedBy), isNull(wishes.reservedName)));
	publish(list.owner.familyId, 'together');
}
