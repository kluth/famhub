/**
 * Anlässe Außenstehender (AS-20): Geschenk, Budget und Zusage für Feiern anderer –
 * mit Erinnerungen „Geschenk besorgen“ und „Zusagen bis …“ im Fristenwächter.
 */
import { and, asc, eq, gte } from 'drizzle-orm';
import { db } from './db/index.js';
import { members, occasions } from './db/schema.js';
import { completeDeadline, createDeadline, deleteDeadline, reopenDeadline } from './deadlines.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Geschenk so viele Tage vorher besorgt haben */
export const GIFT_LEAD_DAYS = 3;

export type Occasion = typeof occasions.$inferSelect;

export async function listOccasions(familyId: string, today: string) {
	return db
		.select()
		.from(occasions)
		.where(and(eq(occasions.familyId, familyId), gte(occasions.date, today)))
		.orderBy(asc(occasions.date));
}

async function getOccasion(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [o] = await db
		.select()
		.from(occasions)
		.where(and(eq(occasions.id, id), eq(occasions.familyId, familyId)));
	return o ?? null;
}

export async function addOccasion(familyId: string, form: FormData, today: string) {
	const person = str(form, 'person', { label: 'Für wen', max: 60 });
	const title = str(form, 'title', { label: 'Anlass', max: 60 });
	const date = raw(form, 'date');
	if (!DATE.test(date) || date < today)
		throw new FormError('Bitte ein Datum ab heute angeben.', 'date');
	const memberRaw = raw(form, 'memberId');
	let memberId: string | null = null;
	if (memberRaw) {
		const [m] = await db
			.select({ id: members.id })
			.from(members)
			.where(and(eq(members.familyId, familyId), eq(members.id, memberRaw)))
			.catch(() => []);
		if (!m) throw new FormError('Diese Person gibt es nicht.', 'memberId');
		memberId = m.id;
	}
	const gift = raw(form, 'gift').trim().slice(0, 120) || null;
	const budgetRaw = raw(form, 'budget').trim();
	const budget = budgetRaw ? Number(budgetRaw) : null;
	if (budget !== null && (!Number.isInteger(budget) || budget < 0 || budget > 2000)) {
		throw new FormError('Bitte ein Budget in ganzen Euro (0–2000) angeben.', 'budget');
	}
	const rsvpBy = raw(form, 'rsvpBy') || null;
	if (rsvpBy && (!DATE.test(rsvpBy) || rsvpBy > date)) {
		throw new FormError('„Zusagen bis“ muss vor dem Anlass liegen.', 'rsvpBy');
	}
	const label = `${title} von ${person}`;
	const giftDue = addDays(date, -GIFT_LEAD_DAYS) < today ? today : addDays(date, -GIFT_LEAD_DAYS);
	const giftDeadlineId = await createDeadline(familyId, {
		title: `Geschenk besorgen: ${label}`.slice(0, 80),
		icon: '📦',
		due: giftDue,
		memberId: null,
		note: [gift, budget !== null ? `Budget ${budget} €` : null].filter(Boolean).join(' · ') || null,
		leadDays: [7, 1],
		repeatMonths: null
	}).catch(() => null);
	const rsvpDeadlineId =
		rsvpBy && rsvpBy >= today
			? await createDeadline(familyId, {
					title: `Zusagen: ${label}`.slice(0, 80),
					icon: '✍️',
					due: rsvpBy,
					memberId: null,
					note: null,
					leadDays: [1],
					repeatMonths: null
				}).catch(() => null)
			: null;
	await db.insert(occasions).values({
		familyId,
		person,
		title,
		date,
		memberId,
		gift,
		budget,
		rsvpBy,
		giftDeadlineId,
		rsvpDeadlineId
	});
	publish(familyId, 'orga');
}

export async function setRsvp(familyId: string, id: string, rsvp: string) {
	if (rsvp !== 'open' && rsvp !== 'yes' && rsvp !== 'no')
		throw new FormError('Unbekannte Antwort.');
	const o = await getOccasion(familyId, id);
	if (!o) throw new FormError('Anlass nicht gefunden.');
	await db.update(occasions).set({ rsvp }).where(eq(occasions.id, o.id));
	if (o.rsvpDeadlineId) {
		if (rsvp === 'open') await reopenDeadline(familyId, o.rsvpDeadlineId);
		else await completeDeadline(familyId, o.rsvpDeadlineId);
	}
	// Abgesagt: kein Geschenk nötig
	if (o.giftDeadlineId && rsvp === 'no' && !o.giftDone)
		await completeDeadline(familyId, o.giftDeadlineId);
	if (o.giftDeadlineId && rsvp !== 'no' && !o.giftDone)
		await reopenDeadline(familyId, o.giftDeadlineId);
	publish(familyId, 'orga');
}

export async function setGiftDone(familyId: string, id: string, done: boolean) {
	const o = await getOccasion(familyId, id);
	if (!o) throw new FormError('Anlass nicht gefunden.');
	await db.update(occasions).set({ giftDone: done }).where(eq(occasions.id, o.id));
	if (o.giftDeadlineId) {
		if (done) await completeDeadline(familyId, o.giftDeadlineId);
		else await reopenDeadline(familyId, o.giftDeadlineId);
	}
	publish(familyId, 'orga');
}

export async function removeOccasion(familyId: string, id: string) {
	const o = await getOccasion(familyId, id);
	if (!o) return;
	await db.delete(occasions).where(eq(occasions.id, o.id));
	for (const d of [o.giftDeadlineId, o.rsvpDeadlineId]) {
		if (d) await deleteDeadline(familyId, d).catch(() => null);
	}
	publish(familyId, 'orga');
}
