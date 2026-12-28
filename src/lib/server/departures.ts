/**
 * Abfahrtsmonitor mit Fahrplandaten von Transitous (offene, von Freiwilligen betriebene
 * MOTIS-Instanz, https://transitous.org). Die Nutzungsregeln verlangen einen
 * User-Agent mit Kontakt, einen sichtbaren Quellen-Link und sparsame Abfragen – deshalb
 * werden Abfahrten je Haltestelle eine Minute zwischengespeichert und nur geholt, wenn eine
 * Ansicht sie braucht.
 */
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { TRANSITOUS_API_URL } from '$app/env/private';
import { db } from './db/index.js';
import { families, members, noticeLog, transitStops, type TransitStop } from './db/schema.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { lessonsBetween } from './untis.js';
import { schoolDay } from '#lib/school.js';
import { localTime } from '#lib/time.js';
import { publish } from './events.js';
import { FormError, raw, str } from './validation.js';
import {
	MAX_STOPS,
	MAX_WALK_MINUTES,
	STOP_LABEL_MAX,
	commuteNotice,
	commuteProblem,
	commuteWindow,
	filterDepartures,
	watchedDeparture,
	parseLines,
	parseStopMatches,
	parseStopTimes,
	type Departure,
	type StopMatch
} from '#lib/departures.js';

const USER_AGENT = 'FamHub/1.0 (Familien-Dashboard, privat; github.com/kluth/famhub)';
const TTL_MS = 60_000;
/** Ist die API weg, zeigen wir noch so lange die letzten Abfahrten */
const STALE_MS = 10 * 60_000;
const MAX_CACHE = 200;
const UUID = /^[0-9a-f-]{36}$/i;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

const cache = new Map<string, { at: number; list: Departure[] }>();
const pending = new Map<string, Promise<Departure[]>>();

async function getJson(path: string, timeoutMs: number): Promise<unknown> {
	const res = await fetch(`${TRANSITOUS_API_URL}${path}`, {
		headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
		signal: AbortSignal.timeout(timeoutMs)
	});
	if (!res.ok) throw new Error(`Fahrplan-API: ${res.status}`);
	return res.json();
}

/** Haltestellen suchen (Name, Ort) */
export async function searchStops(query: string): Promise<StopMatch[]> {
	const q = query.trim();
	if (q.length < 3) throw new FormError('Bitte mindestens drei Buchstaben eingeben.');
	try {
		const body = await getJson(
			`/api/v1/geocode?text=${encodeURIComponent(q.slice(0, 80))}&type=STOP&language=de&numResults=8`,
			10_000
		);
		return parseStopMatches(body);
	} catch {
		throw new FormError('Die Fahrplanauskunft ist gerade nicht erreichbar.');
	}
}

async function fetchDepartures(stopId: string): Promise<Departure[]> {
	const body = await getJson(
		`/api/v6/stoptimes?stopId=${encodeURIComponent(stopId)}&n=24&language=de`,
		10_000
	);
	const list = parseStopTimes(body);
	if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
	cache.set(stopId, { at: Date.now(), list });
	return list;
}

/**
 * Abfahrten einer Haltestelle – aus dem Zwischenspeicher, sonst frisch. Wartet höchstens
 * `waitMs`; dauert es länger, kommt der letzte Stand und die Abfrage läuft im Hintergrund weiter.
 */
export async function departuresAt(stopId: string, waitMs = 4000): Promise<Departure[] | null> {
	const hit = cache.get(stopId);
	if (hit && Date.now() - hit.at < TTL_MS) return hit.list;
	let job = pending.get(stopId);
	if (!job) {
		job = fetchDepartures(stopId).finally(() => pending.delete(stopId));
		pending.set(stopId, job);
	}
	const stale = hit && Date.now() - hit.at < STALE_MS ? hit.list : null;
	const timeout = new Promise<null>((r) => setTimeout(() => r(null), waitMs).unref());
	try {
		return (await Promise.race([job, timeout])) ?? stale;
	} catch {
		return stale;
	}
}

export type StopBoard = {
	id: string;
	name: string;
	label: string | null;
	walkMinutes: number;
	memberIds: string[];
	/** null: Fahrplan gerade nicht erreichbar */
	departures: Departure[] | null;
};

/** Abfahrten für die gegebenen Haltestellen (gefiltert nach Linien und Richtung) */
export async function boards(stops: TransitStop[], waitMs?: number): Promise<StopBoard[]> {
	return Promise.all(
		stops.map(async (s) => {
			const list = await departuresAt(s.stopId, waitMs);
			return {
				id: s.id,
				name: s.name,
				label: s.label,
				walkMinutes: s.walkMinutes,
				memberIds: s.memberIds,
				departures: list && filterDepartures(list, { lines: s.lines, direction: s.direction })
			};
		})
	);
}

export function listStops(familyId: string) {
	return db
		.select()
		.from(transitStops)
		.where(eq(transitStops.familyId, familyId))
		.orderBy(asc(transitStops.createdAt));
}

export type StopInput = {
	label: string | null;
	walkMinutes: number;
	lines: string[];
	direction: string | null;
	memberIds: string[];
	showFrom: string;
	showUntil: string;
	watchTime: string | null;
	rideMinutes: number | null;
};

export function parseStopForm(form: FormData): StopInput {
	const label = str(form, 'label', { label: 'Name', max: STOP_LABEL_MAX, optional: true });
	const walk = Number(raw(form, 'walkMinutes') || '0');
	if (!Number.isInteger(walk) || walk < 0 || walk > MAX_WALK_MINUTES) {
		throw new FormError(`Fußweg bitte in Minuten (0 bis ${MAX_WALK_MINUTES}).`, 'walkMinutes');
	}
	const direction = str(form, 'direction', { label: 'Richtung', max: 40, optional: true });
	const showFrom = raw(form, 'showFrom') || '06:30';
	const showUntil = raw(form, 'showUntil') || '08:30';
	if (!HM.test(showFrom) || !HM.test(showUntil) || showFrom === showUntil) {
		throw new FormError('Bitte ein gültiges Zeitfenster angeben.');
	}
	const watchTime = raw(form, 'watchTime') || null;
	if (watchTime && !HM.test(watchTime)) {
		throw new FormError('Bitte eine gültige Uhrzeit für die Verbindung angeben.', 'watchTime');
	}
	const rideRaw = raw(form, 'rideMinutes');
	const ride = rideRaw ? Number(rideRaw) : null;
	if (ride !== null && (!Number.isInteger(ride) || ride < 1 || ride > MAX_WALK_MINUTES * 2)) {
		throw new FormError(
			`Fahrzeit bitte in Minuten (1 bis ${MAX_WALK_MINUTES * 2}).`,
			'rideMinutes'
		);
	}
	return {
		watchTime,
		rideMinutes: ride,
		label: label || null,
		walkMinutes: walk,
		lines: parseLines(raw(form, 'lines')),
		direction: direction || null,
		memberIds: form
			.getAll('memberIds')
			.map(String)
			.filter((id) => UUID.test(id))
			.slice(0, 12),
		showFrom,
		showUntil
	};
}

async function checkMembers(familyId: string, ids: string[]) {
	if (!ids.length) return;
	const found = await db
		.select({ id: members.id })
		.from(members)
		.where(and(eq(members.familyId, familyId), inArray(members.id, ids)));
	if (found.length !== new Set(ids).size) throw new FormError('Unbekanntes Familienmitglied.');
}

export async function addStop(
	familyId: string,
	stop: { stopId: string; name: string },
	input: StopInput
) {
	const stopId = stop.stopId.trim();
	const name = stop.name.trim().slice(0, 120);
	if (!stopId || stopId.length > 200 || !name) {
		throw new FormError('Bitte zuerst eine Haltestelle suchen und auswählen.');
	}
	await checkMembers(familyId, input.memberIds);
	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(transitStops)
		.where(eq(transitStops.familyId, familyId));
	if (count >= MAX_STOPS) throw new FormError(`Höchstens ${MAX_STOPS} Haltestellen.`);
	await db.insert(transitStops).values({ familyId, stopId, name, ...input });
	publish(familyId, 'travel');
}

export async function updateStop(familyId: string, id: string, input: StopInput) {
	if (!UUID.test(id)) throw new FormError('Haltestelle nicht gefunden.');
	await checkMembers(familyId, input.memberIds);
	const [row] = await db
		.update(transitStops)
		.set(input)
		.where(and(eq(transitStops.id, id), eq(transitStops.familyId, familyId)))
		.returning({ id: transitStops.id });
	if (!row) throw new FormError('Haltestelle nicht gefunden.');
	publish(familyId, 'travel');
}

export async function removeStop(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db
		.delete(transitStops)
		.where(and(eq(transitStops.id, id), eq(transitStops.familyId, familyId)));
	publish(familyId, 'travel');
}

/** Nur für Tests: Zwischenspeicher leeren */
export function clearDepartureCache() {
	cache.clear();
}

/**
 * Pendel-Hinweis (P8): Werktags in der Stunde vor der eingestellten Verbindung prüfen, ob sie
 * ausfällt oder sich verspätet – je Haltestelle, Tag und Art höchstens eine Mitteilung.
 */
export async function sendCommuteNotices(now = new Date()) {
	const watched = await db
		.select({ stop: transitStops, timezone: families.timezone })
		.from(transitStops)
		.innerJoin(families, eq(families.id, transitStops.familyId))
		.where(and(isNotNull(transitStops.watchTime), isNull(families.disabledAt)));
	let sent = 0;
	for (const { stop, timezone } of watched) {
		const clock = localTime(now, timezone);
		const today = todayFor({ timezone }, now);
		const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
		if (!stop.watchTime || !commuteWindow(stop.watchTime, clock, weekday)) continue;
		const list = await departuresAt(stop.stopId);
		if (!list) continue;
		const filtered = filterDepartures(list, { lines: stop.lines, direction: stop.direction });
		const mine = watchedDeparture(filtered, stop.watchTime, timezone);
		const problem = mine && commuteProblem(mine);
		if (!mine || !problem) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: stop.familyId, key: `commute:${stop.id}:${today}:${problem}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		const people = await db
			.select({ id: members.id, name: members.displayName, role: members.role })
			.from(members)
			.where(eq(members.familyId, stop.familyId));
		const kids = people.filter(
			(p) => p.role === 'child' && (!stop.memberIds.length || stop.memberIds.includes(p.id))
		);
		const lessons = stop.rideMinutes ? await lessonsBetween(stop.familyId, today, today) : [];
		const school = kids.flatMap((k) => {
			const day = schoolDay(
				lessons.filter((l) => l.memberId === k.id),
				today
			);
			return day?.start ? [{ name: k.name, start: day.start }] : [];
		});
		const parents = people.filter((p) => p.role === 'parent').map((p) => p.id);
		sent++;
		notify(
			stop.memberIds.length
				? { familyId: stop.familyId, memberIds: [...new Set([...stop.memberIds, ...parents])] }
				: { familyId: stop.familyId, onlyParents: true },
			{
				kind: 'travel',
				...commuteNotice({
					stop: stop.label ?? stop.name,
					watched: mine,
					problem,
					later: filtered,
					timeZone: timezone,
					rideMinutes: stop.rideMinutes,
					school
				}),
				url: '/app/departures',
				tag: `commute-${stop.id}`
			}
		);
	}
	return sent;
}
