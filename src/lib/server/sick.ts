/**
 * Krank-Kaskade (P7): Wird ein Kind krank eingetragen, erfahren es alle, die es betrifft –
 * wer bringen/abholen sollte, und die Eltern mit einer Liste, was ausfällt und wen man
 * anrufen sollte. Dazu Kinderkrankentage und „Wer bleibt zu Hause?“.
 */
import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import { db } from './db/index.js';
import { absences, families, healthContacts, members, type Family } from './db/schema.js';
import { eventsForDays } from './calendar.js';
import { listEscortChanges, listEscortPlan } from './escort.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { FormError, raw } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { ESCORT_KINDS, resolveEscort, shortDay } from '#lib/escort.js';
import { localTime } from '#lib/time.js';
import { KIOSK_VIEWER, memberViewer } from '#lib/calendar/filters.js';
import { holidayName } from '#lib/holidays.js';
import { sickWeekdays, whoStaysHome, type StayHomeOption } from '#lib/absence.js';
import { vulnerableWarnings } from '#lib/care.js';
import { vulnerableRelatives } from './care.js';

/** So weit im Voraus benachrichtigen (längere Krankheiten werden täglich neu eingetragen) */
const CASCADE_DAYS = 7;
const UUID = /^[0-9a-f-]{36}$/i;

/** Kontaktarten, die zu einem Kind gehören */
export const CHILD_CONTACT_KINDS = {
	school: 'Schule/Kita',
	care: 'Hort/Betreuung',
	club: 'Verein/Kurs'
} as const;
export type ChildContactKind = keyof typeof CHILD_CONTACT_KINDS;

export function isChildContactKind(v: unknown): v is ChildContactKind {
	return typeof v === 'string' && Object.hasOwn(CHILD_CONTACT_KINDS, v);
}

export async function sickCascade(
	family: Pick<Family, 'id' | 'timezone'>,
	child: { id: string; displayName: string },
	from: string,
	to: string,
	actorId: string | null
) {
	const until = to < addDays(from, CASCADE_DAYS - 1) ? to : addDays(from, CASCADE_DAYS - 1);
	const days: string[] = [];
	for (let d = from; d <= until; d = addDays(d, 1)) days.push(d);
	const [plan, changes, events, people] = await Promise.all([
		listEscortPlan(family.id),
		listEscortChanges(family.id, from, until),
		eventsForDays(family, from, days.length, memberViewer(child.id)),
		db
			.select({ id: members.id, name: members.displayName })
			.from(members)
			.where(eq(members.familyId, family.id))
	]);
	const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? '';

	// 1. Bringen/Abholen entfällt – Bescheid an die Eingeteilten
	const perEscort = new Map<string, string[]>();
	for (const day of days) {
		for (const kind of ESCORT_KINDS) {
			const e = resolveEscort(plan, changes, child.id, day, kind);
			if (!e?.escortId || e.status === 'off' || e.status === 'open') continue;
			const label = `${kind === 'bring' ? 'Bringen' : 'Abholen'} ${shortDay(day)}`;
			perEscort.set(e.escortId, [...(perEscort.get(e.escortId) ?? []), label]);
		}
	}
	for (const [escortId, list] of perEscort) {
		if (escortId === actorId) continue;
		notify(
			{ familyId: family.id, memberIds: [escortId] },
			{
				kind: 'orga',
				title: `🤒 ${child.displayName} ist krank`,
				body: `Entfällt: ${list.join(', ')}.`,
				url: '/app/escort',
				tag: `sick-${child.id}-${from}`
			}
		);
	}

	// 2. Termine, bei denen das Kind dabei wäre
	const missed = events
		.filter((e) => e.memberIds.includes(child.id))
		.map((e) => {
			const day = e.allDay && e.startDate ? e.startDate : null;
			return `${e.title} (${day ? shortDay(day) : localTime(e.startAt, family.timezone)})`;
		});
	const escorts = [...perEscort.keys()].filter((id) => id !== actorId).map(nameOf);
	// 3. Gefährdete Angehörige (ON-12): Oma, Uropa … mit Terminen in den Krankheitstagen
	const warnings = await vulnerableLines(family, child.displayName, from, days.length);
	const parts = [
		missed.length ? `Fällt aus: ${missed.slice(0, 5).join(', ')}.` : null,
		escorts.length
			? `${escorts.join(' und ')} weiß Bescheid, dass Bringen/Abholen entfällt.`
			: null,
		...warnings,
		'Krankmeldung, Kontakte und „Wer bleibt zu Hause?“ in der App.'
	].filter(Boolean);
	notify(
		{ familyId: family.id, onlyParents: true, exceptMemberId: actorId },
		{
			kind: 'orga',
			title: `🤒 ${child.displayName} ist krank eingetragen`,
			body: parts.join(' '),
			url: '/app/escort#krank',
			tag: `sick-${child.id}-${from}`
		}
	);
	return { missed, escorts, warnings };
}

/** Gefährdete Angehörige und ihre Termine in den Krankheitstagen (höchstens eine Woche) */
export async function vulnerableLines(
	family: Pick<Family, 'id' | 'timezone'>,
	childName: string,
	from: string,
	days: number
) {
	const persons = await vulnerableRelatives(family.id);
	if (!persons.length) return [];
	const events = await eventsForDays(family, from, Math.min(days, CASCADE_DAYS), KIOSK_VIEWER);
	return vulnerableWarnings(childName, persons, events, (e) =>
		e.allDay && e.startDate ? shortDay(e.startDate) : localTime(e.startAt, family.timezone)
	);
}

// ── Kontakte je Kind ───────────────────────────────────────────────────────

export function listChildContacts(familyId: string) {
	return db
		.select({
			id: healthContacts.id,
			memberId: healthContacts.memberId,
			kind: healthContacts.kind,
			name: healthContacts.name,
			phone: healthContacts.phone,
			email: healthContacts.email
		})
		.from(healthContacts)
		.where(
			and(
				eq(healthContacts.familyId, familyId),
				inArray(healthContacts.kind, Object.keys(CHILD_CONTACT_KINDS))
			)
		)
		.orderBy(asc(healthContacts.position), asc(healthContacts.createdAt));
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function addChildContact(familyId: string, form: FormData) {
	const memberId = raw(form, 'memberId');
	const kind = raw(form, 'kind');
	const name = raw(form, 'name').trim().slice(0, 80);
	const phone = raw(form, 'phone').trim().slice(0, 40);
	const email = raw(form, 'email').trim().slice(0, 120);
	if (!UUID.test(memberId)) throw new FormError('Bitte ein Kind wählen.', 'memberId');
	const [child] = await db
		.select({ role: members.role })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	if (child?.role !== 'child') throw new FormError('Bitte ein Kind wählen.', 'memberId');
	if (!isChildContactKind(kind)) throw new FormError('Bitte eine Art wählen.', 'kind');
	if (!name)
		throw new FormError('Bitte einen Namen angeben (z. B. Grundschule, Frau Berg).', 'name');
	if (!phone && !email) throw new FormError('Telefon oder E-Mail angeben.', 'phone');
	if (email && !EMAIL.test(email))
		throw new FormError('Diese E-Mail-Adresse stimmt nicht.', 'email');
	await db.insert(healthContacts).values({
		familyId,
		memberId,
		kind,
		name,
		phone,
		email: email || null
	});
	publish(familyId, 'health');
}

export async function removeChildContact(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(healthContacts)
		.where(
			and(
				eq(healthContacts.id, id),
				eq(healthContacts.familyId, familyId),
				inArray(healthContacts.kind, Object.keys(CHILD_CONTACT_KINDS))
			)
		);
	publish(familyId, 'health');
}

// ── Kinderkrankentage und „Wer bleibt zu Hause?“ ───────────────────────────

/** Krank-Tage dieses Jahres je Kind und je Elternteil (wer zu Hause blieb) */
export async function sickDays(family: Pick<Family, 'id' | 'state'>, year: number) {
	const rows = await db
		.select({
			memberId: absences.memberId,
			fromDay: absences.fromDay,
			toDay: absences.toDay,
			reason: absences.reason,
			caregiverId: absences.caregiverId
		})
		.from(absences)
		.where(
			and(
				eq(absences.familyId, family.id),
				eq(absences.reason, 'sick'),
				lte(absences.fromDay, `${year}-12-31`),
				gte(absences.toDay, `${year}-01-01`)
			)
		);
	const skip = (d: string) => !!holidayName(d, family.state);
	const children = [...new Set(rows.map((r) => r.memberId))];
	return children.map((childId) => {
		const mine = rows.filter((r) => r.memberId === childId);
		const byCaregiver: Record<string, number> = {};
		for (const r of mine) {
			if (!r.caregiverId) continue;
			byCaregiver[r.caregiverId] =
				(byCaregiver[r.caregiverId] ?? 0) + sickWeekdays([r], childId, year, skip);
		}
		return { childId, total: sickWeekdays(mine, childId, year, skip), byCaregiver };
	});
}

/** Wer bleibt beim kranken Kind? Für den Tag `day`: Termine der Eltern und genommene Tage */
export async function stayHomeSuggestion(
	family: Pick<Family, 'id' | 'timezone' | 'state'>,
	childId: string,
	day: string
) {
	const year = Number(day.slice(0, 4));
	const [parents, events, used] = await Promise.all([
		db
			.select({ id: members.id, name: members.displayName })
			.from(members)
			.where(and(eq(members.familyId, family.id), eq(members.role, 'parent'))),
		eventsForDays(family, day, 1, { kind: 'kiosk' }),
		sickDays(family, year)
	]);
	const mine = used.find((u) => u.childId === childId);
	const options: StayHomeOption[] = parents.map((p) => ({
		memberId: p.id,
		name: p.name,
		busy: events.filter((e) => !e.allDay && e.memberIds.includes(p.id)).length,
		used: mine?.byCaregiver[p.id] ?? 0
	}));
	return whoStaysHome(options);
}

/** Wer bleibt zu Hause – am Ausfall vermerkt (zählt für die Kinderkrankentage) */
export async function setCaregiver(familyId: string, absenceId: string, caregiverId: string) {
	if (!UUID.test(absenceId)) throw new FormError('Nicht gefunden.');
	if (caregiverId && !UUID.test(caregiverId)) throw new FormError('Bitte ein Elternteil wählen.');
	if (caregiverId) {
		const [p] = await db
			.select({ role: members.role })
			.from(members)
			.where(and(eq(members.id, caregiverId), eq(members.familyId, familyId)));
		if (p?.role !== 'parent') throw new FormError('Bitte ein Elternteil wählen.');
	}
	await db
		.update(absences)
		.set({ caregiverId: caregiverId || null })
		.where(and(eq(absences.id, absenceId), eq(absences.familyId, familyId)));
	publish(familyId, 'morning');
}

export async function saveSickSettings(familyId: string, form: FormData) {
	const bonus = Number(raw(form, 'standInBonus') || 0);
	const limit = Number(raw(form, 'sickDayLimit') || 0);
	if (!Number.isInteger(bonus) || bonus < 0 || bonus > 50) {
		throw new FormError('Bonus zwischen 0 und 50 Punkten.', 'standInBonus');
	}
	if (!Number.isInteger(limit) || limit < 0 || limit > 100) {
		throw new FormError('Zwischen 0 und 100 Tagen.', 'sickDayLimit');
	}
	await db
		.update(families)
		.set({ standInBonus: bonus, sickDayLimit: limit })
		.where(eq(families.id, familyId));
	publish(familyId, 'family');
}
