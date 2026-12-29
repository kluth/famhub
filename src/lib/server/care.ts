/**
 * Angehörige pflegen (P20c): Oma & Co. mit Fahrdienst, Pflegekassen-Fristen, Pflegetagebuch,
 * Medikamentenplan (über eine verknüpfte Person) und Warnung, wenn jemand in der Familie krank ist.
 */
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	careEntries,
	families,
	medications,
	members,
	noticeLog,
	relatives,
	type Family
} from './db/schema.js';
import { FormError, raw, str } from './validation.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { isValidDate } from '#lib/special-days.js';
import { activeOn } from '#lib/health.js';
import { hourIn } from '#lib/time.js';
import { careReminders, isCareKind, overdue, upcoming } from '#lib/care.js';

const UUID = /^[0-9a-f-]{36}$/i;
const MAX_RELATIVES = 8;

async function once(familyId: string, key: string) {
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId, key })
		.onConflictDoNothing()
		.returning();
	return !!fresh;
}

export function listRelatives(familyId: string) {
	return db
		.select()
		.from(relatives)
		.where(eq(relatives.familyId, familyId))
		.orderBy(asc(relatives.createdAt));
}

/** Für die Krank-Kaskade: wer bei Krankheit gefährdet ist */
export function vulnerableRelatives(familyId: string) {
	return db
		.select({ name: relatives.name, memberId: relatives.memberId })
		.from(relatives)
		.where(and(eq(relatives.familyId, familyId), eq(relatives.vulnerable, true)));
}

async function memberIn(familyId: string, id: string) {
	if (!id) return null;
	if (!UUID.test(id)) throw new FormError('Person nicht gefunden.');
	const [m] = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.id, id), eq(members.familyId, familyId)));
	if (!m) throw new FormError('Person nicht gefunden.');
	return m.id;
}

function relativeInput(form: FormData) {
	const level = Number(raw(form, 'careLevel') || '0');
	if (!Number.isInteger(level) || level < 0 || level > 5) {
		throw new FormError('Pflegegrad bitte 0 bis 5.', 'careLevel');
	}
	return {
		name: str(form, 'name', { label: 'Name', max: 40 }),
		phone: str(form, 'phone', { label: 'Telefon', max: 40, optional: true }) || null,
		notes: str(form, 'notes', { label: 'Hinweise', max: 500, optional: true }) || null,
		careLevel: level,
		cared: form.get('cared') === 'on',
		vulnerable: form.get('vulnerable') === 'on'
	};
}

export async function addRelative(familyId: string, form: FormData) {
	const input = relativeInput(form);
	const memberId = await memberIn(familyId, raw(form, 'memberId'));
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(relatives)
		.where(eq(relatives.familyId, familyId));
	if (n >= MAX_RELATIVES) throw new FormError(`Höchstens ${MAX_RELATIVES} Angehörige.`);
	await db.insert(relatives).values({ familyId, memberId, ...input });
	publish(familyId, 'health');
	return input.name;
}

export async function updateRelative(familyId: string, form: FormData) {
	const id = raw(form, 'id');
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	const input = relativeInput(form);
	const memberId = await memberIn(familyId, raw(form, 'memberId'));
	await db
		.update(relatives)
		.set({ memberId, ...input })
		.where(and(eq(relatives.id, id), eq(relatives.familyId, familyId)));
	publish(familyId, 'health');
}

export async function removeRelative(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(relatives).where(and(eq(relatives.id, id), eq(relatives.familyId, familyId)));
	publish(familyId, 'health');
}

async function relativeOf(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	const [r] = await db
		.select()
		.from(relatives)
		.where(and(eq(relatives.id, id), eq(relatives.familyId, familyId)));
	if (!r) throw new FormError('Nicht gefunden.');
	return r;
}

export async function addCareEntry(
	familyId: string,
	form: FormData,
	createdBy: string,
	today: string
) {
	const rel = await relativeOf(familyId, raw(form, 'relativeId'));
	const kind = raw(form, 'kind');
	if (!isCareKind(kind)) throw new FormError('Unbekannte Art.');
	const on = raw(form, 'on').trim() || today;
	if (!isValidDate(on)) throw new FormError('Bitte ein gültiges Datum.', 'on');
	const time = raw(form, 'time').trim() || null;
	if (time && !/^\d{2}:\d{2}$/.test(time))
		throw new FormError('Uhrzeit bitte wie „09:30“.', 'time');
	const title = str(form, 'title', {
		label: kind === 'diary' ? 'Was wurde gemacht' : kind === 'ride' ? 'Wohin' : 'Frist',
		max: 120
	});
	const minText = raw(form, 'minutes').trim();
	const minutes = minText ? Number(minText) : null;
	if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)) {
		throw new FormError('Minuten bitte als ganze Zahl.', 'minutes');
	}
	const driverId = kind === 'ride' ? await memberIn(familyId, raw(form, 'driverId')) : null;
	await db.insert(careEntries).values({
		familyId,
		relativeId: rel.id,
		kind,
		on,
		time,
		title,
		driverId,
		minutes: kind === 'diary' ? minutes : null,
		createdBy
	});
	publish(familyId, 'health');
	return { kind, name: rel.name };
}

/** „Ich fahre“: Fahrt übernehmen (oder wieder abgeben) */
export async function claimRide(familyId: string, id: string, memberId: string | null) {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	await db
		.update(careEntries)
		.set({ driverId: memberId })
		.where(
			and(eq(careEntries.id, id), eq(careEntries.familyId, familyId), eq(careEntries.kind, 'ride'))
		);
	publish(familyId, 'health');
}

export async function doneCareEntry(familyId: string, id: string) {
	if (!UUID.test(id)) throw new FormError('Nicht gefunden.');
	await db
		.update(careEntries)
		.set({ done: true })
		.where(and(eq(careEntries.id, id), eq(careEntries.familyId, familyId)));
	publish(familyId, 'health');
}

export async function removeCareEntry(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(careEntries)
		.where(and(eq(careEntries.id, id), eq(careEntries.familyId, familyId)));
	publish(familyId, 'health');
}

export async function careOverview(family: Pick<Family, 'id' | 'timezone'>) {
	const today = todayFor(family);
	const [people, entries] = await Promise.all([
		listRelatives(family.id),
		db
			.select()
			.from(careEntries)
			.where(eq(careEntries.familyId, family.id))
			.orderBy(desc(careEntries.on), desc(careEntries.time))
	]);
	const linked = people.flatMap((p) => (p.memberId ? [p.memberId] : []));
	const meds = linked.length
		? await db
				.select()
				.from(medications)
				.where(and(eq(medications.familyId, family.id), inArray(medications.memberId, linked)))
		: [];
	return {
		today,
		relatives: people.map((p) => {
			const mine = entries.filter((e) => e.relativeId === p.id);
			const typed = mine.map(
				(e) => ({ ...e, kind: isCareKind(e.kind) ? e.kind : 'diary' }) as const
			);
			return {
				...p,
				upcoming: upcoming(typed, today),
				overdue: overdue(typed, today),
				diary: typed.filter((e) => e.kind === 'diary').slice(0, 10),
				diaryAll: typed.filter((e) => e.kind === 'diary'),
				meds: meds
					.filter((m) => m.memberId === p.memberId && activeOn(m, today))
					.map((m) => ({
						id: m.id,
						name: m.name,
						dose: m.dose,
						times: m.times,
						asNeeded: m.asNeeded
					}))
			};
		})
	};
}

/** Erinnerungen: Fahrt morgen (Fahrer oder „Wer fährt?“), Fristen in 7 Tagen und heute */
export async function sendCareNotices(now = new Date()) {
	const fams = await db.select({ id: families.id, timezone: families.timezone }).from(families)
		.where(sql`exists (select 1 from ${careEntries} where ${careEntries.familyId} = ${families.id}
			and ${careEntries.done} = false and ${careEntries.kind} <> 'diary')`);
	for (const family of fams) {
		// Abends um 18 Uhr für morgen, Fristen gleich mit
		if (hourIn(now, family.timezone) < 18) continue;
		const today = todayFor(family, now);
		const [people, entries] = await Promise.all([
			listRelatives(family.id),
			db
				.select()
				.from(careEntries)
				.where(and(eq(careEntries.familyId, family.id), eq(careEntries.done, false)))
		]);
		const typed = entries.flatMap((e) => (isCareKind(e.kind) ? [{ ...e, kind: e.kind }] : []));
		for (const r of careReminders(typed, today)) {
			const e = r.entry;
			const who = people.find((p) => p.id === entries.find((x) => x.id === e.id)?.relativeId);
			const name = who?.name ?? 'Angehörige';
			const key = `care:${r.kind}:${e.id}:${today}`;
			if (!(await once(family.id, key))) continue;
			const at = e.time ? ` um ${e.time}` : '';
			if (r.kind === 'ride-open') {
				notify(
					{ familyId: family.id, onlyParents: true },
					{
						kind: 'health',
						title: `🚗 Wer fährt ${name} morgen?`,
						body: `${e.title}${at} – noch niemand eingetragen.`,
						url: '/app/health/angehoerige',
						tag: key
					}
				);
			} else if (r.kind === 'ride' && e.driverId) {
				notify(
					{ familyId: family.id, memberIds: [e.driverId] },
					{
						kind: 'health',
						title: `🚗 Morgen fährst du ${name}`,
						body: `${e.title}${at}.`,
						url: '/app/health/angehoerige',
						tag: key
					}
				);
			} else if (r.kind === 'deadline') {
				notify(
					{ familyId: family.id, onlyParents: true },
					{
						kind: 'health',
						title: `📌 ${name}: ${r.days ? 'in einer Woche' : 'heute'} fällig`,
						body: e.title,
						url: '/app/health/angehoerige',
						tag: key
					}
				);
			}
		}
	}
}
