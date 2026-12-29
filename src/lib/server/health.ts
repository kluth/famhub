/**
 * Gesundheit: Pollenflug (DWD), Medikamente mit Erinnerung, Vorsorge-Untersuchungen,
 * Impfungen und die Infos für den Babysitter.
 */
import { DWD_POLLEN_URL } from '$app/env/private';
import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	checkups,
	families,
	healthContacts,
	medicationDoses,
	medications,
	members,
	noticeLog,
	vaccinations,
	type Family,
	type Medication,
	type Device,
	tickBites
} from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import { addDays } from '#lib/chores/schedule.js';
import { getKioskMember } from './auth.js';
import { sendYearNotices } from './health-year.js';
import { parseDayPattern, patternEnd } from '#lib/pharmacy.js';
import { isValidDate } from '#lib/special-days.js';
import { hourIn, isNightHour, localTime, zonedToUtc } from '#lib/time.js';
import {
	CONTACT_KINDS,
	DOSE_REMIND_AFTER_MIN,
	MAX_CONTACTS,
	MAX_DOSE_TIMES,
	MAX_MEDICATIONS,
	POISON_CENTRES,
	POLLEN_REGIONS,
	MAX_PRN_HOURS,
	MAX_PRN_PER_DAY,
	VACCINE_REMIND_DAYS,
	activeOn,
	prnStatus,
	prnWarning,
	checkupPlan,
	doseSlots,
	isPollenType,
	parsePollen,
	parseTimes,
	type ContactKind,
	type PollenForecast,
	maskDiscreet
} from '#lib/health.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

// ── Pollen ────────────────────────────────────────────────────────────────────────────────────

/** Die DWD-Datei kommt einmal am Tag (11 Uhr); stündlich nachsehen reicht. */
const POLLEN_TTL_MS = 60 * 60_000;
const POLLEN_BACKOFF_MS = 10 * 60_000;
const POLLEN_STALE_MS = 36 * 60 * 60_000;

let pollenCache: {
	json: unknown;
	fetchedAt: number;
	failedAt?: number;
	pending?: Promise<unknown>;
} | null = null;

async function pollenFile(now = Date.now()): Promise<unknown> {
	const c = pollenCache;
	if (c?.json && now - c.fetchedAt < POLLEN_TTL_MS) return c.json;
	if (c?.failedAt && now - c.failedAt < POLLEN_BACKOFF_MS) {
		return c.json && now - c.fetchedAt < POLLEN_STALE_MS ? c.json : null;
	}
	if (c?.pending) return c.pending;
	const pending = fetch(DWD_POLLEN_URL, {
		signal: AbortSignal.timeout(10_000),
		headers: { accept: 'application/json' }
	})
		.then(async (res) => {
			if (!res.ok) throw new Error(`DWD antwortet mit ${res.status}`);
			const json: unknown = await res.json();
			pollenCache = { json, fetchedAt: Date.now() };
			return json;
		})
		.catch((e: unknown) => {
			console.warn('Pollenflug nicht geladen:', e instanceof Error ? e.message : e);
			const old = pollenCache;
			pollenCache = {
				json: old?.json ?? null,
				fetchedAt: old?.fetchedAt ?? 0,
				failedAt: Date.now()
			};
			return old?.json && Date.now() - old.fetchedAt < POLLEN_STALE_MS ? old.json : null;
		});
	pollenCache = { json: c?.json ?? null, fetchedAt: c?.fetchedAt ?? 0, pending };
	return pending;
}

/** Vorhersage für das Gebiet der Familie (null: kein Gebiet, DWD nicht erreichbar) */
export async function pollenForecast(regionId: number | null): Promise<PollenForecast | null> {
	if (regionId === null) return null;
	const json = await pollenFile();
	return json ? parsePollen(json, regionId) : null;
}

/** Nur für Tests */
export function clearPollenCache() {
	pollenCache = null;
}

export async function savePollenRegion(familyId: string, form: FormData) {
	const value = raw(form, 'region');
	const region = value === '' ? null : Number(value);
	if (region !== null && !POLLEN_REGIONS.some((r) => r.id === region)) {
		throw new FormError('Bitte ein Gebiet aus der Liste wählen.', 'region');
	}
	await db.update(families).set({ pollenRegion: region }).where(eq(families.id, familyId));
	publish(familyId, 'family');
}

export async function saveAllergies(familyId: string, memberId: string, values: string[]) {
	const allergies = [...new Set(values.filter(isPollenType))];
	await db
		.update(members)
		.set({ pollenAllergies: allergies })
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	publish(familyId, 'health');
}

// ── Medikamente ───────────────────────────────────────────────────────────────────────────────

export function listMedications(familyId: string) {
	return db
		.select()
		.from(medications)
		.where(eq(medications.familyId, familyId))
		.orderBy(asc(medications.startOn), asc(medications.name));
}

export function dosesBetween(familyId: string, from: string, to: string) {
	return db
		.select({
			id: medicationDoses.id,
			medicationId: medicationDoses.medicationId,
			day: medicationDoses.day,
			time: medicationDoses.time,
			givenAt: medicationDoses.givenAt,
			givenBy: medicationDoses.givenBy
		})
		.from(medicationDoses)
		.where(
			and(
				eq(medicationDoses.familyId, familyId),
				gte(medicationDoses.day, from),
				lte(medicationDoses.day, to)
			)
		)
		.orderBy(asc(medicationDoses.day), asc(medicationDoses.time));
}

async function memberOf(familyId: string, memberId: string) {
	if (!UUID.test(memberId)) return null;
	const [m] = await db
		.select({ id: members.id, displayName: members.displayName, role: members.role })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	return m ?? null;
}

function optionalDate(form: FormData, name: string, label: string): string | null {
	const value = raw(form, name).trim();
	if (!value) return null;
	if (!isValidDate(value)) throw new FormError(`${label}: bitte ein gültiges Datum angeben.`, name);
	return value;
}

export type MedicationInput = {
	memberId: string;
	name: string;
	dose: string | null;
	times: string[];
	startOn: string;
	endOn: string | null;
	asNeeded: boolean;
	minHours: number | null;
	maxPerDay: number | null;
	note: string | null;
	days: number[];
	discreet: boolean;
};

export async function parseMedicationForm(
	familyId: string,
	form: FormData,
	today: string
): Promise<MedicationInput> {
	const member = await memberOf(familyId, raw(form, 'memberId'));
	if (!member) throw new FormError('Für wen ist das Medikament?', 'memberId');
	const name = str(form, 'name', { label: 'Medikament', max: 60 });
	const dose = str(form, 'dose', { label: 'Menge', max: 40, optional: true }) || null;
	const asNeeded = form.get('asNeeded') === 'on';
	let times: string[] = [];
	if (!asNeeded) {
		const parsed = parseTimes(raw(form, 'times'));
		if (!parsed?.length) {
			throw new FormError('Bitte Uhrzeiten angeben, z. B. „8:00, 13:00, 20:00“.', 'times');
		}
		if (parsed.length > MAX_DOSE_TIMES) {
			throw new FormError(`Höchstens ${MAX_DOSE_TIMES} Uhrzeiten am Tag.`, 'times');
		}
		times = parsed;
	}
	const startOn = optionalDate(form, 'startOn', 'Ab') ?? today;
	let endOn = optionalDate(form, 'endOn', 'Bis');
	const days = Number(raw(form, 'days') || 0);
	if (!endOn && Number.isInteger(days) && days > 0 && days <= 365) {
		endOn = addDays(startOn, days - 1);
	}
	// Behandlungsplan: nur an bestimmten Tagen („1, 8–10“), endet mit dem letzten Tag
	const pattern = asNeeded ? [] : parseDayPattern(raw(form, 'pattern'));
	if (!pattern) {
		throw new FormError('Behandlungstage z. B. so angeben: „1, 8–10“.', 'pattern');
	}
	if (pattern.length && !endOn) endOn = patternEnd(startOn, pattern);
	if (endOn && endOn < startOn) throw new FormError('„Bis“ liegt vor „Ab“.', 'endOn');
	const note = str(form, 'note', { label: 'Hinweis', max: 200, optional: true }) || null;
	const limit = (key: string, max: number, label: string) => {
		const text = raw(form, key).trim();
		if (!asNeeded || !text) return null;
		const n = Number(text.replace(',', '.'));
		if (!Number.isInteger(n) || n < 1 || n > max) {
			throw new FormError(`${label}: bitte eine ganze Zahl von 1 bis ${max}.`, key);
		}
		return n;
	};
	const minHours = limit('minHours', MAX_PRN_HOURS, 'Mindestabstand');
	const maxPerDay = limit('maxPerDay', MAX_PRN_PER_DAY, 'Höchstens');
	return {
		memberId: member.id,
		name,
		dose,
		times,
		startOn,
		endOn,
		asNeeded,
		minHours,
		maxPerDay,
		note,
		days: pattern,
		discreet: form.get('discreet') === 'on'
	};
}

export async function addMedication(familyId: string, input: MedicationInput) {
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(medications)
		.where(eq(medications.familyId, familyId));
	if (count >= MAX_MEDICATIONS) {
		throw new FormError(`Höchstens ${MAX_MEDICATIONS} Medikamente – alte bitte löschen.`);
	}
	await db.insert(medications).values({ familyId, ...input });
	publish(familyId, 'health');
}

export async function updateMedication(familyId: string, id: string, input: MedicationInput) {
	if (!UUID.test(id)) return false;
	const rows = await db
		.update(medications)
		.set(input)
		.where(and(eq(medications.id, id), eq(medications.familyId, familyId)))
		.returning({ id: medications.id });
	publish(familyId, 'health');
	return rows.length > 0;
}

/** Einnahme beenden (bleibt im Verlauf) */
export async function stopMedication(familyId: string, id: string, today: string) {
	if (!UUID.test(id)) return;
	await db
		.update(medications)
		.set({ endOn: addDays(today, -1) })
		.where(and(eq(medications.id, id), eq(medications.familyId, familyId)));
	publish(familyId, 'health');
}

export async function removeMedication(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(medications)
		.where(and(eq(medications.id, id), eq(medications.familyId, familyId)));
	publish(familyId, 'health');
}

async function medicationOf(familyId: string, id: string): Promise<Medication | null> {
	if (!UUID.test(id)) return null;
	const [m] = await db
		.select()
		.from(medications)
		.where(and(eq(medications.id, id), eq(medications.familyId, familyId)));
	return m ?? null;
}

/**
 * Dosis abhaken. Feste Zeit: `time` muss eine der Uhrzeiten sein (doppelt zählt nicht).
 * Bei Bedarf: die aktuelle Uhrzeit wird eingetragen.
 */
export type GiveResult = 'ok' | 'unknown' | 'inactive' | 'already' | { warning: string };

export async function giveDose(
	family: Pick<Family, 'id' | 'timezone'>,
	input: { medicationId: string; time: string | null; givenBy: string | null; force?: boolean },
	now = new Date()
): Promise<GiveResult> {
	const med = await medicationOf(family.id, input.medicationId);
	if (!med) return 'unknown';
	const day = todayFor(family, now);
	if (!activeOn(med, day)) return 'inactive';
	let time: string;
	if (med.asNeeded) {
		time = localTime(now, family.timezone);
		// Mindestabstand und Höchstmenge: warnen, Eltern können trotzdem eintragen
		if (!input.force) {
			const status = prnStatus(med, await givenSince(family.id, [med.id], now), now);
			const warning = prnWarning(med.name, med, status, (d) => localTime(d, family.timezone));
			if (warning) return { warning };
		}
	} else if (input.time && med.times.includes(input.time)) time = input.time;
	else return 'unknown';
	const rows = await db
		.insert(medicationDoses)
		.values({ familyId: family.id, medicationId: med.id, day, time, givenBy: input.givenBy })
		.onConflictDoNothing()
		.returning({ id: medicationDoses.id });
	publish(family.id, 'health');
	return rows.length ? 'ok' : 'already';
}

/** Gaben der letzten 48 Stunden (für Mindestabstand und Höchstmenge) */
async function givenSince(familyId: string, medicationIds: string[], now: Date) {
	if (!medicationIds.length) return [];
	const rows = await db
		.select({ medicationId: medicationDoses.medicationId, givenAt: medicationDoses.givenAt })
		.from(medicationDoses)
		.where(
			and(
				eq(medicationDoses.familyId, familyId),
				inArray(medicationDoses.medicationId, medicationIds),
				gte(medicationDoses.givenAt, new Date(now.getTime() - MAX_PRN_HOURS * 3_600_000))
			)
		);
	return rows.map((r) => r.givenAt);
}

/** Stand je Bedarfsmedikament: wie oft in 24 Std., ab wann wieder, Warnung */
export async function prnOverview(
	family: Pick<Family, 'id' | 'timezone'>,
	meds: Medication[],
	now = new Date()
) {
	const prn = meds.filter((m) => m.asNeeded);
	return Promise.all(
		prn.map(async (m) => {
			const status = prnStatus(m, await givenSince(family.id, [m.id], now), now);
			return {
				medicationId: m.id,
				count: status.count,
				maxPerDay: m.maxPerDay,
				minHours: m.minHours,
				next: status.next ? localTime(status.next, family.timezone) : null,
				warning: prnWarning(m.name, m, status, (d) => localTime(d, family.timezone))
			};
		})
	);
}

/** Versehentlich abgehakt: wieder öffnen (nur heute) */
export async function undoDose(family: Pick<Family, 'id' | 'timezone'>, doseId: string) {
	if (!UUID.test(doseId)) return;
	await db
		.delete(medicationDoses)
		.where(
			and(
				eq(medicationDoses.id, doseId),
				eq(medicationDoses.familyId, family.id),
				eq(medicationDoses.day, todayFor(family))
			)
		);
	publish(family.id, 'health');
}

/** Heute fällige feste Dosen für Tablet und Startseite */
export async function dosesToday(family: Pick<Family, 'id' | 'timezone'>, now = new Date()) {
	const today = todayFor(family, now);
	const [meds, doses] = await Promise.all([
		listMedications(family.id),
		dosesBetween(family.id, today, today)
	]);
	const active = meds.filter((m) => activeOn(m, today));
	return {
		medications: active,
		doses,
		slots: doseSlots(active, doses, today, localTime(now, family.timezone))
	};
}

/** Fürs Tablet: diskrete Medikamente nur für die Person selbst oder Eltern lesbar (P20) */
export async function kioskDoses(
	family: Pick<Family, 'id' | 'timezone'>,
	device: Device,
	now = new Date()
) {
	const [d, viewer] = await Promise.all([dosesToday(family, now), getKioskMember(device)]);
	return { ...d, ...maskDiscreet(d, viewer) };
}

// ── Vorsorge und Impfungen ────────────────────────────────────────────────────────────────────

export function listCheckups(familyId: string) {
	return db
		.select({ memberId: checkups.memberId, code: checkups.code, doneOn: checkups.doneOn })
		.from(checkups)
		.where(eq(checkups.familyId, familyId));
}

export async function setCheckup(
	familyId: string,
	memberId: string,
	code: string,
	done: boolean,
	doneOn: string | null
) {
	const member = await memberOf(familyId, memberId);
	if (!member) throw new FormError('Kind nicht gefunden.');
	if (!/^(U1|U2|U3|U4|U5|U6|U7|U7a|U8|U9|J1)$/.test(code))
		throw new FormError('Unbekannte Untersuchung.');
	if (doneOn && !isValidDate(doneOn)) throw new FormError('Bitte ein gültiges Datum angeben.');
	if (done) {
		await db
			.insert(checkups)
			.values({ familyId, memberId, code, doneOn })
			.onConflictDoUpdate({ target: [checkups.memberId, checkups.code], set: { doneOn } });
	} else {
		await db.delete(checkups).where(and(eq(checkups.memberId, memberId), eq(checkups.code, code)));
	}
	publish(familyId, 'health');
}

export function listVaccinations(familyId: string) {
	return db
		.select()
		.from(vaccinations)
		.where(eq(vaccinations.familyId, familyId))
		.orderBy(asc(vaccinations.givenOn), asc(vaccinations.dueOn), asc(vaccinations.createdAt));
}

export async function addVaccination(familyId: string, form: FormData) {
	const member = await memberOf(familyId, raw(form, 'memberId'));
	if (!member) throw new FormError('Für wen ist die Impfung?', 'memberId');
	const name = str(form, 'name', { label: 'Impfung', max: 80 });
	const givenOn = optionalDate(form, 'givenOn', 'Geimpft am');
	const dueOn = optionalDate(form, 'dueOn', 'Nächste fällig');
	if (!givenOn && !dueOn) {
		throw new FormError('Bitte „geimpft am“ oder „nächste fällig“ angeben.', 'givenOn');
	}
	const note = str(form, 'note', { label: 'Hinweis', max: 120, optional: true }) || null;
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(vaccinations)
		.where(eq(vaccinations.memberId, member.id));
	if (count >= 80) throw new FormError('Zu viele Einträge für diese Person.');
	await db
		.insert(vaccinations)
		.values({ familyId, memberId: member.id, name, givenOn, dueOn, note });
	publish(familyId, 'health');
}

/** Fällige Impfung erledigt: heute als gegeben eintragen, Fälligkeit löschen */
export async function vaccinationDone(familyId: string, id: string, today: string) {
	if (!UUID.test(id)) return;
	await db
		.update(vaccinations)
		.set({ givenOn: today, dueOn: null })
		.where(and(eq(vaccinations.id, id), eq(vaccinations.familyId, familyId)));
	publish(familyId, 'health');
}

export async function removeVaccination(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(vaccinations)
		.where(and(eq(vaccinations.id, id), eq(vaccinations.familyId, familyId)));
	publish(familyId, 'health');
}

// ── Babysitter ────────────────────────────────────────────────────────────────────────────────

export function listContacts(familyId: string) {
	return db
		.select()
		.from(healthContacts)
		.where(
			and(
				eq(healthContacts.familyId, familyId),
				// Kontakte je Kind (Schule, Hort, Verein) gehören zur Krank-Hilfe
				inArray(healthContacts.kind, Object.keys(CONTACT_KINDS))
			)
		)
		.orderBy(asc(healthContacts.position), asc(healthContacts.createdAt));
}

export async function addContact(familyId: string, form: FormData) {
	const kind = raw(form, 'kind') as ContactKind;
	if (!(kind in CONTACT_KINDS)) throw new FormError('Bitte eine Art wählen.', 'kind');
	const name = str(form, 'name', { label: 'Name', max: 60 });
	const phone = str(form, 'phone', { label: 'Telefon', max: 30 });
	if (!/^[+\d][\d\s/()-]{2,}$/.test(phone)) {
		throw new FormError('Bitte eine Telefonnummer angeben (Ziffern, Leerzeichen, +).', 'phone');
	}
	const note = str(form, 'note', { label: 'Hinweis', max: 80, optional: true }) || null;
	const list = await listContacts(familyId);
	if (list.length >= MAX_CONTACTS) throw new FormError(`Höchstens ${MAX_CONTACTS} Nummern.`);
	const order = Object.keys(CONTACT_KINDS).indexOf(kind);
	await db
		.insert(healthContacts)
		.values({ familyId, kind, name, phone, note, position: order * 100 + list.length });
	publish(familyId, 'health');
}

export async function removeContact(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(healthContacts)
		.where(and(eq(healthContacts.id, id), eq(healthContacts.familyId, familyId)));
	publish(familyId, 'health');
}

/** Infos für den Babysitter: Giftnotruf, allgemeine Hinweise */
export async function saveBabysitterInfo(familyId: string, form: FormData) {
	const centre = raw(form, 'poisonCentre');
	if (centre && !POISON_CENTRES.some((c) => c.key === centre)) {
		throw new FormError('Bitte einen Giftnotruf aus der Liste wählen.', 'poisonCentre');
	}
	const note = str(form, 'note', { label: 'Hinweise', max: 1000, optional: true }) || null;
	await db
		.update(families)
		.set({ poisonCentre: centre || null, babysitterNote: note })
		.where(eq(families.id, familyId));
	publish(familyId, 'family');
}

/** Hinweise je Kind: Allergien/Unverträglichkeiten, Schlafenszeit */
export async function saveChildInfo(familyId: string, form: FormData) {
	const member = await memberOf(familyId, raw(form, 'memberId'));
	if (!member) throw new FormError('Person nicht gefunden.');
	const notes = str(form, 'healthNotes', { label: 'Hinweise', max: 300, optional: true }) || null;
	const bedtime = raw(form, 'bedtime').trim() || null;
	if (bedtime && !HM.test(bedtime)) throw new FormError('Schlafenszeit als HH:MM.', 'bedtime');
	await db.update(members).set({ healthNotes: notes, bedtime }).where(eq(members.id, member.id));
	publish(familyId, 'members');
}

/** Babysitter-Modus bis zur Uhrzeit (heute, oder morgen, wenn sie schon vorbei ist) */
export async function startBabysitter(
	family: Pick<Family, 'id' | 'timezone'>,
	until: string,
	now = new Date()
) {
	if (!HM.test(until)) throw new FormError('Bis wann? Bitte eine Uhrzeit angeben.', 'until');
	const today = todayFor(family, now);
	const nowHm = localTime(now, family.timezone);
	const day = until > nowHm ? today : addDays(today, 1);
	const end = zonedToUtc(day, until, family.timezone);
	await db.update(families).set({ babysitterUntil: end }).where(eq(families.id, family.id));
	publish(family.id, 'family');
	return end;
}

export async function stopBabysitter(familyId: string) {
	await db.update(families).set({ babysitterUntil: null }).where(eq(families.id, familyId));
	publish(familyId, 'family');
}

// ── Erinnerungen ──────────────────────────────────────────────────────────────────────────────

async function once(familyId: string, key: string) {
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId, key })
		.onConflictDoNothing()
		.returning();
	return !!fresh;
}

/**
 * Medikamente: Ist eine Dosis 15 Minuten nach der Uhrzeit noch nicht abgehakt, bekommen die
 * Eltern (und die Person selbst, wenn sie ein Konto hat) eine Mitteilung – auch nachts, denn die
 * Uhrzeit haben die Eltern selbst eingetragen. Spätestens 3 Stunden danach wird nicht mehr erinnert.
 */
export async function sendDoseReminders(
	family: Pick<Family, 'id' | 'timezone'>,
	people: { id: string; displayName: string; role: string }[],
	now = new Date()
) {
	const { slots } = await dosesToday(family, now);
	const parents = people.filter((p) => p.role === 'parent').map((p) => p.id);
	const day = todayFor(family, now);
	let sent = 0;
	for (const s of slots) {
		const late = -s.inMinutes;
		if (s.given || late < DOSE_REMIND_AFTER_MIN || late > 180) continue;
		if (!(await once(family.id, `dose:${s.medicationId}:${day}:${s.time}`))) continue;
		const who = people.find((p) => p.id === s.memberId);
		sent++;
		notify(
			{ familyId: family.id, memberIds: [...new Set([...parents, s.memberId])] },
			{
				kind: 'health',
				title: `💊 ${who?.displayName ?? 'Medikament'}: ${s.name} (${s.time})`,
				body: `${s.dose ? `${s.dose} – ` : ''}noch nicht abgehakt. Schon gegeben?`,
				url: '/app/health',
				tag: `dose-${s.medicationId}-${s.time}`,
				actions: [
					{
						action: 'given',
						title: 'Gegeben',
						post: '/app/health?/give',
						fields: { medicationId: s.medicationId, time: s.time }
					}
				]
			}
		);
	}
	return sent;
}

/**
 * Vorsorge und Impfungen: tagsüber einmal melden, wenn eine U-Untersuchung fällig wird, zwei
 * Wochen vor Ende der Toleranz und zwei Wochen vor einer Impfung sowie am Tag selbst.
 */
export async function sendCheckupReminders(
	family: Pick<Family, 'id' | 'timezone' | 'nightStart' | 'nightEnd'>,
	people: { id: string; displayName: string; role: string; birthday: string | null }[],
	now = new Date()
) {
	const hour = hourIn(now, family.timezone);
	if (isNightHour(hour, family.nightStart, family.nightEnd) || hour < 9) return 0;
	const today = todayFor(family, now);
	const parents = people.filter((p) => p.role === 'parent').map((p) => p.id);
	const [done, vacc] = await Promise.all([listCheckups(family.id), listVaccinations(family.id)]);
	let sent = 0;
	const send = (key: string, title: string, body: string) =>
		once(family.id, key).then((fresh) => {
			if (!fresh) return;
			sent++;
			notify(
				{ familyId: family.id, memberIds: parents },
				{ kind: 'health', title, body, url: '/app/health', tag: key }
			);
		});
	for (const child of people.filter((p) => p.role === 'child' && p.birthday)) {
		const mine = Object.fromEntries(
			done.filter((c) => c.memberId === child.id).map((c) => [c.code, c.doneOn])
		);
		for (const c of checkupPlan(child.birthday!, mine, today)) {
			if (c.code === 'U1') continue;
			if (c.state === 'due' && today <= addDays(c.from, 13)) {
				await send(
					`checkup:${child.id}:${c.code}:due`,
					`🩺 ${child.displayName}: ${c.code} ist dran`,
					`Zeitraum ${c.period} – bitte Termin beim Kinderarzt machen.`
				);
			}
			if ((c.state === 'due' || c.state === 'grace') && today >= addDays(c.tolTo, -14)) {
				await send(
					`checkup:${child.id}:${c.code}:last`,
					`🩺 ${child.displayName}: ${c.code} bald zu spät`,
					`Spätestens bis ${germanDate(c.tolTo)} – danach zahlt die Kasse sie nicht mehr.`
				);
			}
		}
	}
	for (const v of vacc) {
		if (!v.dueOn) continue;
		const who = people.find((p) => p.id === v.memberId);
		if (!who) continue;
		if (today >= addDays(v.dueOn, -VACCINE_REMIND_DAYS) && today < v.dueOn) {
			await send(
				`vacc:${v.id}:${v.dueOn}:soon`,
				`💉 ${who.displayName}: ${v.name}`,
				`Fällig am ${germanDate(v.dueOn)} – Termin schon gemacht?`
			);
		} else if (today >= v.dueOn && today <= addDays(v.dueOn, 7)) {
			await send(
				`vacc:${v.id}:${v.dueOn}:due`,
				`💉 ${who.displayName}: ${v.name} ist fällig`,
				`Seit ${germanDate(v.dueOn)}.`
			);
		}
	}
	return sent;
}

function germanDate(day: string) {
	const [y, m, d] = day.split('-');
	return `${d}.${m}.${y}`;
}

let running = false;

/** Aus der Erinnerungs-Schleife (jede Minute): Medikamente, Vorsorge, Impfungen */
export async function sendHealthNotices(now = new Date()) {
	if (running) return;
	running = true;
	try {
		const fams = await db
			.select({
				id: families.id,
				timezone: families.timezone,
				nightStart: families.nightStart,
				nightEnd: families.nightEnd
			})
			.from(families)
			.where(
				sql`exists (select 1 from ${medications} where ${medications.familyId} = ${families.id})
					or exists (select 1 from ${members} where ${members.familyId} = ${families.id}
						and ${members.birthday} is not null)
					or exists (select 1 from ${tickBites} where ${tickBites.familyId} = ${families.id}
						and ${tickBites.closed} = false)
					or exists (select 1 from ${checkups} where ${checkups.familyId} = ${families.id})
					or exists (select 1 from ${vaccinations} where ${vaccinations.familyId} = ${families.id}
						and ${vaccinations.dueOn} is not null)`
			);
		for (const family of fams) {
			const people = await db
				.select({
					id: members.id,
					displayName: members.displayName,
					role: members.role,
					birthday: members.birthday
				})
				.from(members)
				.where(eq(members.familyId, family.id));
			await sendDoseReminders(family, people, now);
			await sendCheckupReminders(family, people, now);
			await sendYearNotices(family, now);
		}
	} catch (e) {
		console.error('Gesundheits-Erinnerungen fehlgeschlagen', e);
	} finally {
		running = false;
	}
}

/** Gibt es etwas zu Gesundheit fürs Tablet? (Navigation) */
export async function healthFlags(familyId: string, today: string) {
	const [row] = await db
		.select({
			meds: sql<number>`count(*)::int`
		})
		.from(medications)
		.where(
			and(
				eq(medications.familyId, familyId),
				lte(medications.startOn, today),
				sql`(${medications.endOn} is null or ${medications.endOn} >= ${today})`
			)
		);
	return { medications: (row?.meds ?? 0) > 0 };
}
