/**
 * Notfall-Betreuung (P16): Anfrage parallel an mehrere, die erste Zusage gewinnt.
 * Jeder Empfänger bekommt einen eigenen Link ohne Konto; die Eltern schicken ihn per WhatsApp
 * oder kopieren ihn. Zusage, Absage und „niemand kann“ melden sich als Mitteilung.
 */
import { randomBytes } from 'node:crypto';
import { and, desc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	emergencyRecipients,
	emergencyRequests,
	families,
	healthContacts,
	members,
	type Family,
	type Member
} from './db/schema.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import { FormError, raw } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { MAX_RECIPIENTS, isTime, parseRecipientLines } from '#lib/emergency.js';
import { careDayLabel } from '#lib/holiday-care.js';

const UUID = /^[0-9a-f-]{36}$/i;
const TOKEN = /^[A-Za-z0-9_-]{20,40}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function whenLabel(day: string, today: string) {
	if (day === today) return 'heute';
	if (day === addDays(today, 1)) return 'morgen';
	return `am ${careDayLabel(day)}`;
}

export async function createEmergency(
	family: Pick<Family, 'id' | 'timezone'>,
	actor: Pick<Member, 'id' | 'displayName'>,
	form: FormData
) {
	const today = todayFor(family);
	const day = raw(form, 'day') || today;
	if (!DATE.test(day) || day < today || day > addDays(today, 14)) {
		throw new FormError('Heute oder in den nächsten zwei Wochen, bitte.', 'day');
	}
	const fromTime = raw(form, 'from');
	const toTime = raw(form, 'to');
	if (!isTime(fromTime)) throw new FormError('Bitte eine Uhrzeit (z. B. 14:00).', 'from');
	if (!isTime(toTime) || toTime <= fromTime) throw new FormError('„Bis“ liegt nach „von“.', 'to');
	const people = await db
		.select({ id: members.id, role: members.role })
		.from(members)
		.where(eq(members.familyId, family.id));
	const kids = new Set(people.filter((p) => p.role === 'child').map((p) => p.id));
	const childIds = form
		.getAll('childId')
		.map(String)
		.filter((id) => kids.has(id));
	if (!childIds.length) throw new FormError('Bitte mindestens ein Kind wählen.', 'childId');
	const contactIds = form
		.getAll('contactId')
		.map(String)
		.filter((id) => UUID.test(id));
	const contacts = contactIds.length
		? await db
				.select({ name: healthContacts.name, phone: healthContacts.phone })
				.from(healthContacts)
				.where(and(eq(healthContacts.familyId, family.id), inArray(healthContacts.id, contactIds)))
		: [];
	const recipients = [...contacts, ...parseRecipientLines(raw(form, 'others'))];
	if (!recipients.length) throw new FormError('Bitte mindestens eine Person wählen.', 'contactId');
	if (recipients.length > MAX_RECIPIENTS) {
		throw new FormError(`Höchstens ${MAX_RECIPIENTS} auf einmal.`, 'contactId');
	}
	const message = raw(form, 'message').trim().slice(0, 200) || null;
	const id = await db.transaction(async (tx) => {
		const [request] = await tx
			.insert(emergencyRequests)
			.values({
				familyId: family.id,
				childIds,
				day,
				fromTime,
				toTime,
				message,
				createdBy: actor.id,
				expiresAt: new Date(`${addDays(day, 1)}T23:59:59Z`)
			})
			.returning({ id: emergencyRequests.id });
		await tx.insert(emergencyRecipients).values(
			recipients.map((r) => ({
				requestId: request.id,
				familyId: family.id,
				name: r.name,
				phone: r.phone,
				token: randomBytes(18).toString('base64url')
			}))
		);
		return request.id;
	});
	notify(
		{ familyId: family.id, onlyParents: true, exceptMemberId: actor.id },
		{
			kind: 'family',
			title: `🆘 ${actor.displayName} sucht Betreuung (${whenLabel(day, today)} ${fromTime}–${toTime})`,
			body: `Angefragt: ${recipients.map((r) => r.name).join(', ')}`,
			url: '/app/notfall',
			tag: `emergency-${id}`
		}
	);
	publish(family.id, 'family');
	return id;
}

/** Offene und heutige Anfragen mit allen Antworten */
export async function listEmergencies(familyId: string) {
	const requests = await db
		.select()
		.from(emergencyRequests)
		.where(
			and(eq(emergencyRequests.familyId, familyId), gt(emergencyRequests.expiresAt, new Date()))
		)
		.orderBy(desc(emergencyRequests.createdAt));
	if (!requests.length) return [];
	const recipients = await db
		.select()
		.from(emergencyRecipients)
		.where(
			inArray(
				emergencyRecipients.requestId,
				requests.map((r) => r.id)
			)
		);
	return requests.map((r) => ({
		...r,
		recipients: recipients.filter((x) => x.requestId === r.id)
	}));
}

export async function cancelEmergency(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(emergencyRequests)
		.where(and(eq(emergencyRequests.id, id), eq(emergencyRequests.familyId, familyId)));
	publish(familyId, 'family');
}

export async function emergencyByToken(token: string) {
	if (!TOKEN.test(token)) return null;
	const [row] = await db
		.select({ recipient: emergencyRecipients, request: emergencyRequests })
		.from(emergencyRecipients)
		.innerJoin(emergencyRequests, eq(emergencyRequests.id, emergencyRecipients.requestId))
		.where(and(eq(emergencyRecipients.token, token), gt(emergencyRequests.expiresAt, new Date())));
	if (!row) return null;
	const [family] = await db.select().from(families).where(eq(families.id, row.request.familyId));
	if (!family) return null;
	const kids = row.request.childIds.length
		? await db
				.select({ id: members.id, name: members.displayName })
				.from(members)
				.where(inArray(members.id, row.request.childIds))
		: [];
	let winner: string | null = null;
	if (row.request.takenBy) {
		const [w] = await db
			.select({ name: emergencyRecipients.name })
			.from(emergencyRecipients)
			.where(eq(emergencyRecipients.id, row.request.takenBy));
		winner = w?.name ?? null;
	}
	// In der Reihenfolge der Anfrage – die Datenbank liefert sie sonst beliebig
	const order = row.request.childIds;
	kids.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
	return { ...row, family, children: kids.map((k) => k.name), winner };
}

/**
 * Antwort eines Empfängers. Die erste Zusage gewinnt (bedingtes Update, kein Wettlauf);
 * wer danach zusagt, erfährt „schon geregelt“.
 */
export async function answerEmergency(token: string, yes: boolean) {
	const found = await emergencyByToken(token);
	if (!found) throw new FormError('Diesen Link gibt es nicht (mehr).');
	const { recipient, request, family } = found;
	const today = todayFor(family);
	const when = `${whenLabel(request.day, today)} ${request.fromTime}–${request.toTime}`;
	if (yes) {
		const [won] = await db
			.update(emergencyRequests)
			.set({ takenBy: recipient.id, takenAt: new Date() })
			.where(and(eq(emergencyRequests.id, request.id), isNull(emergencyRequests.takenBy)))
			.returning({ id: emergencyRequests.id });
		if (!won && request.takenBy !== recipient.id) return 'late' as const;
		await db
			.update(emergencyRecipients)
			.set({ answer: 'yes', answeredAt: new Date() })
			.where(eq(emergencyRecipients.id, recipient.id));
		if (won) {
			notify(
				{ familyId: family.id, onlyParents: true },
				{
					kind: 'family',
					title: `✅ ${recipient.name} übernimmt (${when})`,
					body: 'Die anderen Angefragten sehen jetzt „schon geregelt“.',
					url: '/app/notfall',
					tag: `emergency-${request.id}`
				}
			);
		}
		publish(family.id, 'family');
		return 'yes' as const;
	}
	if (request.takenBy === recipient.id) {
		throw new FormError('Du hast schon zugesagt – bitte direkt bei der Familie melden.');
	}
	await db
		.update(emergencyRecipients)
		.set({ answer: 'no', answeredAt: new Date() })
		.where(eq(emergencyRecipients.id, recipient.id));
	if (!request.takenBy) {
		const open = await db
			.select({ answer: emergencyRecipients.answer })
			.from(emergencyRecipients)
			.where(eq(emergencyRecipients.requestId, request.id));
		if (open.every((o) => o.answer === 'no')) {
			notify(
				{ familyId: family.id, onlyParents: true },
				{
					kind: 'family',
					title: `🆘 Niemand kann ${when}`,
					body: 'Alle Angefragten haben abgesagt – bitte weitere fragen.',
					url: '/app/notfall',
					tag: `emergency-${request.id}`
				}
			);
		}
	}
	publish(family.id, 'family');
	return 'no' as const;
}
