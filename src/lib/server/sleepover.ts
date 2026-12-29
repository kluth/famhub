/** Übernachtungsplan (DZ-19): Schlafplätze, Besuche und die Erinnerung „Bett beziehen“ */
import { and, asc, eq, gt } from 'drizzle-orm';
import { db } from './db/index.js';
import { sleepBeds, sleepStays } from './db/schema.js';
import { createDeadline, deleteDeadline } from './deadlines.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import { addDays, dayNumber } from '#lib/chores/schedule.js';
import { MAX_STAY_NIGHTS, type Bed, type Stay } from '#lib/sleepover.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_BEDS = 20;

export async function listBeds(familyId: string): Promise<Bed[]> {
	return db
		.select({ id: sleepBeds.id, name: sleepBeds.name, places: sleepBeds.places })
		.from(sleepBeds)
		.where(eq(sleepBeds.familyId, familyId))
		.orderBy(asc(sleepBeds.createdAt));
}

/** Besuche, die noch nicht abgereist sind */
export async function listStays(familyId: string, today: string): Promise<Stay[]> {
	return db
		.select({
			id: sleepStays.id,
			guest: sleepStays.guest,
			bedId: sleepStays.bedId,
			arrive: sleepStays.arrive,
			depart: sleepStays.depart
		})
		.from(sleepStays)
		.where(and(eq(sleepStays.familyId, familyId), gt(sleepStays.depart, today)))
		.orderBy(asc(sleepStays.arrive), asc(sleepStays.createdAt));
}

export async function addBed(familyId: string, form: FormData) {
	const name = str(form, 'name', { label: 'Schlafplatz', max: 60 });
	const places = Number(raw(form, 'places') || '1');
	if (!Number.isInteger(places) || places < 1 || places > 6) {
		throw new FormError('Bitte 1 bis 6 Plätze angeben.', 'places');
	}
	if ((await listBeds(familyId)).length >= MAX_BEDS) {
		throw new FormError('Es sind schon sehr viele Schlafplätze eingetragen.');
	}
	await db.insert(sleepBeds).values({ familyId, name, places });
	publish(familyId, 'family');
}

export async function removeBed(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(sleepBeds).where(and(eq(sleepBeds.id, id), eq(sleepBeds.familyId, familyId)));
	publish(familyId, 'family');
}

export async function addStay(familyId: string, form: FormData, today: string) {
	const guest = str(form, 'guest', { label: 'Wer', max: 60 });
	const arrive = raw(form, 'arrive');
	const depart = raw(form, 'depart');
	if (!DATE.test(arrive)) throw new FormError('Bitte das Anreisedatum angeben.', 'arrive');
	if (!DATE.test(depart) || depart <= arrive) {
		throw new FormError('Die Abreise muss nach der Anreise liegen.', 'depart');
	}
	if (dayNumber(depart) - dayNumber(arrive) > MAX_STAY_NIGHTS) {
		throw new FormError(`Höchstens ${MAX_STAY_NIGHTS} Nächte.`, 'depart');
	}
	if (depart <= today)
		throw new FormError('Dieser Besuch liegt schon in der Vergangenheit.', 'depart');
	const bedRaw = raw(form, 'bedId');
	const beds = await listBeds(familyId);
	const bed = beds.find((b) => b.id === bedRaw) ?? null;
	if (bedRaw && !bed) throw new FormError('Diesen Schlafplatz gibt es nicht.', 'bedId');
	const due = addDays(arrive, -1) < today ? today : addDays(arrive, -1);
	const deadlineId = await createDeadline(familyId, {
		title: `Bett beziehen für ${guest}${bed ? ` (${bed.name})` : ''}`.slice(0, 80),
		icon: '🔑',
		due,
		memberId: null,
		note: 'Bettwäsche, Handtücher, Zimmer räumen',
		leadDays: [1],
		repeatMonths: null
	}).catch(() => null);
	await db
		.insert(sleepStays)
		.values({ familyId, guest, bedId: bed?.id ?? null, arrive, depart, deadlineId });
	publish(familyId, 'family');
}

export async function moveStay(familyId: string, id: string, bedId: string) {
	if (!UUID.test(id)) return;
	const bed = bedId ? (await listBeds(familyId)).find((b) => b.id === bedId) : null;
	if (bedId && !bed) throw new FormError('Diesen Schlafplatz gibt es nicht.');
	await db
		.update(sleepStays)
		.set({ bedId: bed?.id ?? null })
		.where(and(eq(sleepStays.id, id), eq(sleepStays.familyId, familyId)));
	publish(familyId, 'family');
}

export async function removeStay(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	const [row] = await db
		.delete(sleepStays)
		.where(and(eq(sleepStays.id, id), eq(sleepStays.familyId, familyId)))
		.returning({ deadlineId: sleepStays.deadlineId });
	if (row?.deadlineId) await deleteDeadline(familyId, row.deadlineId).catch(() => null);
	publish(familyId, 'family');
}
