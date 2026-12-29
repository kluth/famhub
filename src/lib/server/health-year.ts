/**
 * Gesundheit im Jahreslauf (P20b): Vorsorge für alle, Grippe im Herbst, Zeckenstich-Nachschau,
 * Pollen- und Hitzetag-Schritte, Gesundheitsbogen.
 */
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	checkups,
	families,
	medications,
	members,
	noticeLog,
	tickBites,
	vaccinations,
	type Family
} from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { listContacts } from './health.js';
import { isValidDate } from '#lib/special-days.js';
import { activeOn, POLLEN_TYPES } from '#lib/health.js';
import { hourIn, isNightHour } from '#lib/time.js';
import {
	ROUTINE_CHECKS,
	TICK_TEXT,
	fluDue,
	healthSheet,
	parseSteps,
	routineChecks,
	tickCheckToday,
	tickChecks
} from '#lib/health-year.js';

const UUID = /^[0-9a-f-]{36}$/i;

async function once(familyId: string, key: string) {
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId, key })
		.onConflictDoNothing()
		.returning();
	return !!fresh;
}
const ROUTINE_CODES = new Set(ROUTINE_CHECKS.map((c) => c.code));

async function memberOf(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [m] = await db
		.select({ id: members.id, displayName: members.displayName })
		.from(members)
		.where(and(eq(members.id, id), eq(members.familyId, familyId)));
	return m ?? null;
}

/** Letzte Grippe-Impfung je Person */
async function lastFlu(familyId: string) {
	const rows = await db
		.select({ memberId: vaccinations.memberId, givenOn: vaccinations.givenOn })
		.from(vaccinations)
		.where(and(eq(vaccinations.familyId, familyId), eq(vaccinations.name, 'Grippe')))
		.orderBy(desc(vaccinations.givenOn));
	const out: Record<string, string> = {};
	for (const r of rows) if (r.givenOn && !out[r.memberId]) out[r.memberId] = r.givenOn;
	return out;
}

export async function yearOverview(family: Pick<Family, 'id' | 'timezone'>) {
	const today = todayFor(family);
	const [people, done, flu, bites] = await Promise.all([
		db
			.select({
				id: members.id,
				displayName: members.displayName,
				role: members.role,
				birthday: members.birthday,
				fluOptIn: members.fluOptIn
			})
			.from(members)
			.where(eq(members.familyId, family.id))
			.orderBy(asc(members.createdAt)),
		db
			.select({ memberId: checkups.memberId, code: checkups.code, doneOn: checkups.doneOn })
			.from(checkups)
			.where(and(eq(checkups.familyId, family.id), inArray(checkups.code, [...ROUTINE_CODES]))),
		lastFlu(family.id),
		db
			.select()
			.from(tickBites)
			.where(and(eq(tickBites.familyId, family.id), eq(tickBites.closed, false)))
			.orderBy(desc(tickBites.bittenOn))
	]);
	return {
		today,
		people: people.map((p) => ({
			...p,
			routines: routineChecks(
				p.birthday,
				Object.fromEntries(done.filter((d) => d.memberId === p.id).map((d) => [d.code, d.doneOn])),
				today
			),
			lastFlu: flu[p.id] ?? null,
			fluDue: fluDue(p.birthday, p.fluOptIn, flu[p.id] ?? null, today)
		})),
		bites: bites.map((b) => ({
			...b,
			checks: tickChecks(b.bittenOn),
			checkToday: tickCheckToday(b.bittenOn, today)
		}))
	};
}

export async function setRoutine(familyId: string, form: FormData) {
	const member = await memberOf(familyId, raw(form, 'memberId'));
	if (!member) throw new FormError('Person nicht gefunden.');
	const code = raw(form, 'code');
	if (!ROUTINE_CODES.has(code)) throw new FormError('Unbekannte Vorsorge.');
	const doneOn = raw(form, 'doneOn').trim();
	if (!isValidDate(doneOn)) throw new FormError('Bitte ein gültiges Datum angeben.', 'doneOn');
	await db
		.insert(checkups)
		.values({ familyId, memberId: member.id, code, doneOn })
		.onConflictDoUpdate({ target: [checkups.memberId, checkups.code], set: { doneOn } });
	publish(familyId, 'health');
}

export async function setFluOptIn(familyId: string, memberId: string, on: boolean) {
	const member = await memberOf(familyId, memberId);
	if (!member) throw new FormError('Person nicht gefunden.');
	await db.update(members).set({ fluOptIn: on }).where(eq(members.id, member.id));
	publish(familyId, 'health');
}

export async function fluGiven(familyId: string, memberId: string, today: string) {
	const member = await memberOf(familyId, memberId);
	if (!member) throw new FormError('Person nicht gefunden.');
	await db
		.insert(vaccinations)
		.values({ familyId, memberId: member.id, name: 'Grippe', givenOn: today });
	publish(familyId, 'health');
}

export async function addTick(familyId: string, form: FormData, today: string) {
	const member = await memberOf(familyId, raw(form, 'memberId'));
	if (!member) throw new FormError('Wer wurde gestochen?', 'memberId');
	const on = raw(form, 'bittenOn').trim() || today;
	if (!isValidDate(on) || on > today) throw new FormError('Bitte ein gültiges Datum.', 'bittenOn');
	const spot = str(form, 'spot', { label: 'Stelle', max: 60, optional: true }) || null;
	await db.insert(tickBites).values({ familyId, memberId: member.id, bittenOn: on, spot });
	publish(familyId, 'health');
	return member.displayName;
}

export async function closeTick(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Eintrag nicht gefunden.');
	await db
		.update(tickBites)
		.set({ closed: true })
		.where(and(eq(tickBites.id, id), eq(tickBites.familyId, familyId)));
	publish(familyId, 'health');
}

export async function saveSteps(familyId: string, form: FormData) {
	await db
		.update(families)
		.set({ pollenSteps: parseSteps(raw(form, 'pollen')), heatSteps: parseSteps(raw(form, 'heat')) })
		.where(eq(families.id, familyId));
	publish(familyId, 'health');
}

/** Gesundheitsbogen für Klassenfahrt, Ferienlager, Schulanmeldung */
export async function sheetFor(family: Pick<Family, 'id' | 'timezone'>, memberId: string) {
	if (!UUID.test(memberId)) return null;
	const [person] = await db
		.select()
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, family.id)));
	if (!person) return null;
	const today = todayFor(family);
	const [meds, vacc, contacts] = await Promise.all([
		db
			.select()
			.from(medications)
			.where(and(eq(medications.familyId, family.id), eq(medications.memberId, memberId))),
		db
			.select({ name: vaccinations.name, givenOn: vaccinations.givenOn })
			.from(vaccinations)
			.where(and(eq(vaccinations.familyId, family.id), eq(vaccinations.memberId, memberId)))
			.orderBy(asc(vaccinations.givenOn)),
		listContacts(family.id)
	]);
	const pollen = POLLEN_TYPES.filter((t) => person.pollenAllergies.includes(t.key)).map(
		// Birke → Birkenpollen, Hasel → Haselpollen
		(t) => `${t.label}${t.label.endsWith('e') ? 'n' : ''}pollen`
	);
	return {
		name: person.displayName,
		text: healthSheet({
			name: person.displayName,
			birthday: person.birthday,
			allergies: pollen,
			healthNotes: person.healthNotes,
			medications: meds
				.filter((m) => activeOn(m, today) || (m.startOn > today && !m.discreet))
				.map((m) => ({ name: m.name, dose: m.dose, times: m.times, asNeeded: m.asNeeded })),
			vaccinations: vacc,
			contacts: contacts
				.filter((c) => c.kind === 'parent' || c.kind === 'doctor')
				.map((c) => ({ name: c.name, phone: c.phone, kind: c.kind }))
		})
	};
}

/** Erinnerungen: Zeckenstich-Nachschau, fällige Vorsorge, Grippe im Herbst – tagsüber, einmal */
export async function sendYearNotices(
	family: Pick<Family, 'id' | 'timezone' | 'nightStart' | 'nightEnd'>,
	now = new Date()
) {
	const hour = hourIn(now, family.timezone);
	if (isNightHour(hour, family.nightStart, family.nightEnd) || hour < 9 || hour >= 20) return 0;
	const year = await yearOverview(family);
	const parents = year.people.filter((p) => p.role === 'parent').map((p) => p.id);
	let sent = 0;
	const send = async (key: string, to: string[], title: string, body: string) => {
		if (!(await once(family.id, key))) return;
		sent++;
		notify(
			{ familyId: family.id, memberIds: to },
			{ kind: 'health', title, body, url: '/app/health/vorsorge', tag: key }
		);
	};
	for (const b of year.bites) {
		if (!b.checkToday) continue;
		const who = year.people.find((p) => p.id === b.memberId);
		await send(
			`tick:${b.id}:${b.checkToday}`,
			parents,
			`🕷️ ${who?.displayName ?? ''}: Zeckenstich nachsehen`,
			`${b.spot ? `${b.spot}: ` : ''}${TICK_TEXT}`
		);
	}
	for (const p of year.people) {
		// Erwachsene bekommen ihre eigene Vorsorge, Kinder laufen über die Eltern
		const to = p.role === 'child' ? parents : [p.id];
		for (const r of p.routines) {
			if (r.state === 'due' && r.dueOn) {
				await send(
					`routine:${p.id}:${r.code}:${r.dueOn}`,
					to,
					`${r.icon} ${p.displayName}: ${r.label}`,
					`Wieder dran – zuletzt am ${r.lastOn?.split('-').reverse().join('.')}. ${r.hint}`
				);
			}
		}
		if (p.fluDue) {
			await send(
				`flu:${p.id}:${year.today.slice(0, 4)}`,
				p.role === 'child' ? parents : [p.id, ...parents.filter((x) => x !== p.id)],
				`💉 ${p.displayName}: Grippe-Impfung`,
				'Herbst ist Grippe-Impfzeit – Termin in der Hausarztpraxis machen.'
			);
		}
	}
	return sent;
}
