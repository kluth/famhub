/**
 * Gesundheit im Jahreslauf (P20a): Hausapotheke und „Darf … wieder in die Schule?“.
 */
import { and, asc, eq, gte, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	families,
	medicationDoses,
	medications,
	medicineCabinet,
	shoppingLists,
	symptomNotes,
	type Family
} from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { publish } from './events.js';
import { addItem } from './shopping.js';
import { isValidDate } from '#lib/special-days.js';
import { BACK_LOOKBACK_DAYS, CABINET_MAX, backToSchool, type BackAnswer } from '#lib/pharmacy.js';

const UUID = /^[0-9a-f-]{36}$/i;

export function listCabinet(familyId: string) {
	return db
		.select()
		.from(medicineCabinet)
		.where(eq(medicineCabinet.familyId, familyId))
		.orderBy(asc(medicineCabinet.name));
}

function optionalDay(form: FormData, name: string, label: string) {
	const value = raw(form, name).trim();
	if (!value) return null;
	if (!isValidDate(value)) throw new FormError(`${label}: bitte ein gültiges Datum.`, name);
	return value;
}

function cabinetInput(form: FormData) {
	const name = str(form, 'name', { label: 'Was', max: 60 });
	const amount = str(form, 'amount', { label: 'Menge', max: 40, optional: true }) || null;
	const expiresOn = optionalDay(form, 'expiresOn', 'Haltbar bis');
	const openedOn = optionalDay(form, 'openedOn', 'Angebrochen am');
	const daysText = raw(form, 'openDays').trim();
	let openDays: number | null = null;
	if (daysText) {
		openDays = Number(daysText);
		if (!Number.isInteger(openDays) || openDays < 1 || openDays > 730) {
			throw new FormError('Nach Anbruch haltbar: 1 bis 730 Tage.', 'openDays');
		}
	}
	const note = str(form, 'note', { label: 'Hinweis', max: 120, optional: true }) || null;
	return { name, amount, expiresOn, openedOn, openDays, note };
}

export async function addCabinet(familyId: string, form: FormData) {
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(medicineCabinet)
		.where(eq(medicineCabinet.familyId, familyId));
	if (count >= CABINET_MAX) throw new FormError(`Höchstens ${CABINET_MAX} Einträge.`);
	await db.insert(medicineCabinet).values({ familyId, ...cabinetInput(form) });
	publish(familyId, 'health');
}

export async function updateCabinet(familyId: string, form: FormData) {
	const id = raw(form, 'id');
	if (!UUID.test(id)) throw new FormError('Eintrag nicht gefunden.');
	await db
		.update(medicineCabinet)
		.set(cabinetInput(form))
		.where(and(eq(medicineCabinet.id, id), eq(medicineCabinet.familyId, familyId)));
	publish(familyId, 'health');
}

/** Heute angebrochen, fast leer umschalten oder entfernen */
export async function cabinetQuick(
	familyId: string,
	id: string,
	what: 'opened' | 'low' | 'remove',
	today: string
) {
	if (!UUID.test(id)) throw new FormError('Eintrag nicht gefunden.');
	const where = and(eq(medicineCabinet.id, id), eq(medicineCabinet.familyId, familyId));
	if (what === 'remove') await db.delete(medicineCabinet).where(where);
	else if (what === 'opened')
		await db.update(medicineCabinet).set({ openedOn: today }).where(where);
	else
		await db
			.update(medicineCabinet)
			.set({ low: sql`not ${medicineCabinet.low}` })
			.where(where);
	publish(familyId, 'health');
}

/** Auf die Drogerie-Liste (oder die erste Liste) setzen; gibt den Listennamen zurück */
export async function cabinetToShopping(familyId: string, id: string, memberId: string | null) {
	if (!UUID.test(id)) throw new FormError('Eintrag nicht gefunden.');
	const [item] = await db
		.select({ name: medicineCabinet.name })
		.from(medicineCabinet)
		.where(and(eq(medicineCabinet.id, id), eq(medicineCabinet.familyId, familyId)));
	if (!item) throw new FormError('Eintrag nicht gefunden.');
	const lists = await db
		.select({ id: shoppingLists.id, name: shoppingLists.name })
		.from(shoppingLists)
		.where(eq(shoppingLists.familyId, familyId))
		.orderBy(asc(shoppingLists.position), asc(shoppingLists.createdAt));
	const list = lists.find((l) => /apothek|drogerie|dm\b|rossmann/i.test(l.name)) ?? lists[0];
	if (!list) throw new FormError('Es gibt noch keine Einkaufsliste.');
	await addItem({ familyId, listId: list.id, input: item.name, memberId });
	return list.name;
}

export async function saveBackRules(familyId: string, form: FormData) {
	const hours = (name: string, label: string) => {
		const n = Number(raw(form, name));
		if (!Number.isInteger(n) || n < 0 || n > 168) {
			throw new FormError(`${label}: 0 bis 168 Stunden.`, name);
		}
		return n;
	};
	await db
		.update(families)
		.set({
			schoolFeverHours: hours('feverHours', 'Fieberfrei'),
			schoolStomachHours: hours('stomachHours', 'Ohne Magen-Darm')
		})
		.where(eq(families.id, familyId));
	publish(familyId, 'health');
}

/** „Darf Ben wieder in die Schule?“ aus dem Protokoll und den Regeln eurer Schule */
export async function backToSchoolFor(
	family: Pick<Family, 'id' | 'schoolFeverHours' | 'schoolStomachHours'>,
	memberId: string,
	now = new Date()
): Promise<BackAnswer> {
	const since = new Date(now.getTime() - BACK_LOOKBACK_DAYS * 86_400_000);
	const [notes, lice] = await Promise.all([
		db
			.select({
				at: symptomNotes.at,
				temperature: symptomNotes.temperature,
				text: symptomNotes.text
			})
			.from(symptomNotes)
			.where(
				and(
					eq(symptomNotes.familyId, family.id),
					eq(symptomNotes.memberId, memberId),
					gte(symptomNotes.at, since)
				)
			),
		db
			.select({ n: sql<number>`count(*)::int` })
			.from(medicationDoses)
			.innerJoin(medications, eq(medications.id, medicationDoses.medicationId))
			.where(
				and(
					eq(medicationDoses.familyId, family.id),
					eq(medications.memberId, memberId),
					gte(medicationDoses.givenAt, since),
					sql`${medications.name} ~* '(laus|läuse|lause)'`
				)
			)
	]);
	return backToSchool(
		notes,
		now,
		{ feverHours: family.schoolFeverHours, stomachHours: family.schoolStomachHours },
		(lice[0]?.n ?? 0) > 0
	);
}
