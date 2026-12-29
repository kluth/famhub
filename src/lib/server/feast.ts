/** Festmenü und Vorbestellungen (DZ-09, DZ-10, DZ-12) am Fest-Planer */
import { and, asc, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { deadlines, members, partyCourses, preOrders } from './db/schema.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import { completeDeadline, createDeadline, deleteDeadline } from './deadlines.js';
import { getParty } from './parties.js';
import { isValidDate } from '#lib/special-days.js';
import { ALLERGEN_NAMES, COURSE_NAMES } from '#lib/feast.js';
import { allergensFrom } from '#lib/picnic-basket.js';
import { listFamilyMembers } from './families.js';

const UUID = /^[0-9a-f-]{36}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MAX_COURSES = 20;
export const MAX_PRE_ORDERS = 20;

function time(form: FormData, name: string): string | null {
	const v = raw(form, name).trim();
	if (!v) return null;
	if (!TIME.test(v)) throw new FormError('Bitte die Uhrzeit als HH:MM angeben.', name);
	return v;
}

function minutes(form: FormData, name: string, label: string, max: number): number | null {
	const v = raw(form, name).trim();
	if (!v) return null;
	const n = Number(v);
	if (!Number.isInteger(n) || n < 0 || n > max) {
		throw new FormError(`Bitte bei „${label}“ eine Zahl von 0 bis ${max} angeben.`, name);
	}
	return n;
}

async function ownParty(familyId: string, partyId: string) {
	const found = await getParty(familyId, partyId);
	if (!found) throw new FormError('Fest nicht gefunden.');
	return found;
}

export async function listCourses(partyId: string) {
	return db
		.select()
		.from(partyCourses)
		.where(eq(partyCourses.partyId, partyId))
		.orderBy(asc(partyCourses.position), asc(partyCourses.createdAt));
}

export function parseCourseForm(form: FormData) {
	const course = raw(form, 'course');
	if (!(COURSE_NAMES as readonly string[]).includes(course)) {
		throw new FormError('Bitte einen Gang wählen.', 'course');
	}
	const dish = str(form, 'dish', { label: 'Gericht', max: 80 });
	const contains = form
		.getAll('contains')
		.filter((v): v is string => typeof v === 'string' && ALLERGEN_NAMES.includes(v));
	const cookMinutes = minutes(form, 'cookMinutes', 'Dauer gesamt', 4320);
	const ovenMinutes = minutes(form, 'ovenMinutes', 'davon im Ofen', 720);
	const ovenTemp = minutes(form, 'ovenTemp', 'Ofen °C', 300);
	return {
		course,
		dish,
		contains: [...new Set(contains)],
		readyAt: time(form, 'readyAt'),
		cookMinutes,
		ovenMinutes,
		ovenTemp
	};
}

export async function addCourse(familyId: string, partyId: string, form: FormData) {
	await ownParty(familyId, partyId);
	const input = parseCourseForm(form);
	const list = await listCourses(partyId);
	if (list.length >= MAX_COURSES) throw new FormError('Das Menü hat schon sehr viele Gänge.');
	const position = Math.max(-1, ...list.map((c) => c.position)) + 1;
	await db.insert(partyCourses).values({ partyId, position, ...input });
	publish(familyId, 'family');
}

export async function updateCourse(familyId: string, partyId: string, form: FormData) {
	await ownParty(familyId, partyId);
	const id = raw(form, 'id');
	if (!UUID.test(id)) throw new FormError('Gang nicht gefunden.');
	await db
		.update(partyCourses)
		.set(parseCourseForm(form))
		.where(and(eq(partyCourses.id, id), eq(partyCourses.partyId, partyId)));
	publish(familyId, 'family');
}

export async function removeCourse(familyId: string, partyId: string, id: string) {
	await ownParty(familyId, partyId);
	if (!UUID.test(id)) return;
	await db
		.delete(partyCourses)
		.where(and(eq(partyCourses.id, id), eq(partyCourses.partyId, partyId)));
	publish(familyId, 'family');
}

/** Wer mitisst: die Familie und alle Gäste, die zugesagt haben oder noch offen sind */
export async function eaters(familyId: string, partyId: string) {
	const { guests } = await ownParty(familyId, partyId);
	const family = await listFamilyMembers(familyId);
	return [
		...family
			.filter((m) => m.role !== 'guest')
			.map((m) => ({ name: m.displayName, allergens: allergensFrom(m.healthNotes) })),
		...guests
			.filter((g) => g.rsvp !== 'no')
			.map((g) => ({ name: g.name, allergens: allergensFrom(g.allergies) }))
	];
}

// --- Vorbestellungen -------------------------------------------------------------

export async function listPreOrders(partyId: string) {
	return db
		.select()
		.from(preOrders)
		.where(eq(preOrders.partyId, partyId))
		.orderBy(asc(preOrders.orderBy), asc(preOrders.createdAt));
}

export async function addPreOrder(familyId: string, partyId: string, form: FormData) {
	const { party } = await ownParty(familyId, partyId);
	const shop = str(form, 'shop', { label: 'Wo', max: 60 });
	const items = str(form, 'items', { label: 'Was', max: 200 });
	const orderBy = raw(form, 'orderBy') || null;
	if (orderBy && !isValidDate(orderBy)) throw new FormError('Bitte ein gültiges Datum.', 'orderBy');
	const pickupDay = raw(form, 'pickupDay') || null;
	if (pickupDay && !isValidDate(pickupDay)) {
		throw new FormError('Bitte ein gültiges Datum.', 'pickupDay');
	}
	if (orderBy && pickupDay && orderBy > pickupDay) {
		throw new FormError('Bestellen muss vor dem Abholen liegen.', 'orderBy');
	}
	const pickupFrom = time(form, 'pickupFrom');
	const pickupTo = time(form, 'pickupTo');
	const memberId = raw(form, 'pickupMemberId') || null;
	if (memberId) {
		const [m] = await db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
		if (!m) throw new FormError('Unbekanntes Familienmitglied.');
	}
	if ((await listPreOrders(partyId)).length >= MAX_PRE_ORDERS) {
		throw new FormError('Es sind schon sehr viele Vorbestellungen eingetragen.');
	}
	const label = `${shop}: ${items}`.slice(0, 70);
	// Fristen über den Fristenwächter: erinnert rechtzeitig und steht in der Übersicht
	const orderDeadlineId = orderBy
		? await createDeadline(familyId, {
				title: `Vorbestellen bei ${label}`.slice(0, 80),
				icon: '📦',
				due: orderBy,
				memberId: null,
				note: `Für ${party.title}`,
				leadDays: [7, 1],
				repeatMonths: null
			})
		: null;
	const window = pickupFrom ? ` (${pickupFrom}${pickupTo ? `–${pickupTo}` : ''})` : '';
	const pickupDeadlineId = pickupDay
		? await createDeadline(familyId, {
				title: `Abholen bei ${label}${window}`.slice(0, 80),
				icon: '📅',
				due: pickupDay,
				memberId,
				note: `Für ${party.title}`,
				leadDays: [1],
				repeatMonths: null
			})
		: null;
	await db.insert(preOrders).values({
		partyId,
		shop,
		items,
		orderBy,
		pickupDay,
		pickupFrom,
		pickupTo,
		pickupMemberId: memberId,
		orderDeadlineId,
		pickupDeadlineId
	});
	publish(familyId, 'family');
}

async function ownPreOrder(familyId: string, partyId: string, id: string) {
	await ownParty(familyId, partyId);
	if (!UUID.test(id)) throw new FormError('Vorbestellung nicht gefunden.');
	const [row] = await db
		.select()
		.from(preOrders)
		.where(and(eq(preOrders.id, id), eq(preOrders.partyId, partyId)));
	if (!row) throw new FormError('Vorbestellung nicht gefunden.');
	return row;
}

/** Bestellt bzw. abgeholt abhaken – die zugehörige Frist ist damit erledigt */
export async function markPreOrder(
	familyId: string,
	partyId: string,
	id: string,
	step: 'ordered' | 'picked'
) {
	const row = await ownPreOrder(familyId, partyId, id);
	if (step === 'ordered') {
		await db.update(preOrders).set({ orderedAt: new Date() }).where(eq(preOrders.id, id));
		if (row.orderDeadlineId) await completeDeadline(familyId, row.orderDeadlineId);
	} else {
		await db
			.update(preOrders)
			.set({ pickedUpAt: new Date(), orderedAt: row.orderedAt ?? new Date() })
			.where(eq(preOrders.id, id));
		for (const d of [row.orderDeadlineId, row.pickupDeadlineId]) {
			if (d) await completeDeadline(familyId, d);
		}
	}
	publish(familyId, 'family');
}

export async function removePreOrder(familyId: string, partyId: string, id: string) {
	const row = await ownPreOrder(familyId, partyId, id);
	await db.delete(preOrders).where(eq(preOrders.id, id));
	for (const d of [row.orderDeadlineId, row.pickupDeadlineId]) {
		if (d) await deleteDeadline(familyId, d);
	}
	publish(familyId, 'family');
}

/** Fristen der Vorbestellungen eines Festes mitlöschen, bevor das Fest geht */
export async function dropPreOrderDeadlines(familyId: string, partyId: string) {
	const rows = await listPreOrders(partyId);
	for (const r of rows) {
		for (const d of [r.orderDeadlineId, r.pickupDeadlineId]) {
			if (d)
				await db
					.delete(deadlines)
					.where(and(eq(deadlines.id, d), eq(deadlines.familyId, familyId)));
		}
	}
}
