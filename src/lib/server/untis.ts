/**
 * Stundenplan aus WebUntis (inoffizielle JSON-RPC-Schnittstelle, wie sie auch die Web-App
 * und die quelloffenen Clients nutzen): Schule suchen, anmelden, Schüler oder Klasse finden,
 * Stunden der nächsten zwei Wochen holen und Änderungen melden.
 *
 * WebUntis-Sitzungen laufen nach wenigen Minuten ab – deshalb liegt das Passwort verschlüsselt
 * in der Datenbank und FamHub meldet sich bei jedem Abgleich neu an und gleich wieder ab.
 */
import { and, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import { UNTIS_API_URL, UNTIS_SCHOOLSEARCH_URL } from '$app/env/private';
import { db } from './db/index.js';
import {
	families,
	members,
	noticeLog,
	schoolLessons,
	untisAccounts,
	untisLinks,
	type Family,
	type UntisAccount
} from './db/schema.js';
import { decryptToken, encryptToken } from './google/crypto.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { RateLimiter } from './rate-limit.js';
import { todayFor } from './today.js';
import { FormError } from './validation.js';
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import { freeDays, manualLessonsBetween } from './timetable.js';
import { hourIn, isNightHour, localTime } from '#lib/time.js';
import {
	SCHOOL_DAYS_AHEAD,
	planLooksEmpty,
	isUnusual,
	isUntisServer,
	lessonsFromUntis,
	schoolDay,
	schoolDayText,
	toUntisDate,
	type Lesson,
	type UntisPeriod,
	type UntisPerson,
	type UntisTimegrid
} from '#lib/school.js';

const CLIENT = 'FamHub';
const TIMEOUT_MS = 15_000;
/** Tagsüber alle 30 Minuten abgleichen, abends und nachts seltener */
const SYNC_DAY_MS = 30 * 60_000;
const SYNC_NIGHT_MS = 3 * 60 * 60_000;
export const MAX_UNTIS_ACCOUNTS = 4;

const connectLimiter = new RateLimiter(6, 15 * 60_000);

export type UntisSchool = { server: string; school: string; name: string; address: string | null };

class UntisError extends Error {
	constructor(
		message: string,
		readonly code: number | null = null
	) {
		super(message);
	}
}

type Session = {
	base: string;
	school: string;
	cookie: string;
	personType: number;
	personId: number;
	klasseId: number | null;
};

function baseFor(server: string): string {
	if (UNTIS_API_URL) return UNTIS_API_URL;
	if (!isUntisServer(server)) throw new FormError('Das ist kein WebUntis-Server.');
	return `https://${server.toLowerCase()}`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
	return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Verständliche Meldung zu einem Fehler von WebUntis */
function untisMessage(e: unknown): string {
	if (e instanceof FormError) return e.message;
	if (e instanceof UntisError) {
		if (e.code === -8504 || e.code === -8502) return 'Benutzername oder Passwort stimmt nicht.';
		if (e.code === -8500) return 'Diese Schule kennt WebUntis nicht.';
		if (e.code === -8520) return 'WebUntis hat die Anmeldung beendet – bitte erneut versuchen.';
		if (e.code === -8509 || e.code === -8511)
			return 'Dieses Konto darf den Stundenplan nicht abrufen.';
		return e.message;
	}
	if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
		return 'WebUntis antwortet gerade nicht.';
	}
	return 'WebUntis ist gerade nicht erreichbar.';
}

async function rpc<T>(
	base: string,
	school: string,
	method: string,
	params: unknown,
	cookie?: string
): Promise<T> {
	const res = await fetch(`${base}/WebUntis/jsonrpc.do?school=${encodeURIComponent(school)}`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'user-agent': CLIENT,
			...(cookie ? { cookie } : {})
		},
		body: JSON.stringify({ id: CLIENT, method, params, jsonrpc: '2.0' }),
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (!res.ok) throw new UntisError(`WebUntis antwortet mit Fehler ${res.status}.`);
	const body = (await res.json()) as unknown;
	if (!isRecord(body)) throw new UntisError('Unerwartete Antwort von WebUntis.');
	if (isRecord(body.error)) {
		const code = typeof body.error.code === 'number' ? body.error.code : null;
		const msg = typeof body.error.message === 'string' ? body.error.message : 'Fehler';
		throw new UntisError(`WebUntis: ${msg}`, code);
	}
	return body.result as T;
}

async function login(
	server: string,
	school: string,
	username: string,
	password: string
): Promise<Session> {
	const base = baseFor(server);
	const result = await rpc<unknown>(base, school, 'authenticate', {
		user: username,
		password,
		client: CLIENT
	});
	if (!isRecord(result) || typeof result.sessionId !== 'string') {
		throw new UntisError('WebUntis hat keine Sitzung geliefert.');
	}
	const schoolCookie = encodeURIComponent(`_${Buffer.from(school).toString('base64')}`);
	return {
		base,
		school,
		cookie: `JSESSIONID=${result.sessionId}; schoolname=${schoolCookie}`,
		personType: typeof result.personType === 'number' ? result.personType : 0,
		personId: typeof result.personId === 'number' ? result.personId : 0,
		klasseId: typeof result.klasseId === 'number' ? result.klasseId : null
	};
}

async function logout(s: Session) {
	await rpc(s.base, s.school, 'logout', {}, s.cookie).catch(() => undefined);
}

/**
 * Für Elternkonten: die eigenen Kinder aus den App-Daten (wie die Untis-Web-App).
 * Liefert null, wenn der Server das nicht kennt – dann bleibt die Klasse als Ausweg.
 */
async function appPeople(s: Session): Promise<UntisPerson[] | null> {
	try {
		const tokenRes = await fetch(`${s.base}/WebUntis/api/token/new`, {
			headers: { cookie: s.cookie, 'user-agent': CLIENT },
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (!tokenRes.ok) return null;
		const token = (await tokenRes.text()).trim();
		if (!token || token.length > 4000) return null;
		const res = await fetch(`${s.base}/WebUntis/api/rest/view/v1/app/data`, {
			headers: { cookie: s.cookie, authorization: `Bearer ${token}`, 'user-agent': CLIENT },
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (!res.ok) return null;
		const data = (await res.json()) as unknown;
		const user = isRecord(data) && isRecord(data.user) ? data.user : null;
		if (!user) return null;
		const toPerson = (x: unknown): UntisPerson | null =>
			isRecord(x) && typeof x.id === 'number'
				? {
						type: 5,
						id: x.id,
						name: (
							(typeof x.displayName === 'string' && x.displayName) ||
							(typeof x.name === 'string' && x.name) ||
							`Schüler ${x.id}`
						).slice(0, 80)
					}
				: null;
		const students = (Array.isArray(user.students) ? user.students : [])
			.map(toPerson)
			.filter((p): p is UntisPerson => !!p);
		if (students.length) return students;
		const own = toPerson(user.person);
		return own && s.personType === 5 ? [{ ...own, id: s.personId || own.id }] : null;
	} catch {
		return null;
	}
}

async function classes(s: Session): Promise<UntisPerson[]> {
	try {
		const list = await rpc<unknown>(s.base, s.school, 'getKlassen', {}, s.cookie);
		return (Array.isArray(list) ? list : [])
			.filter((k): k is { id: number; name: string } => isRecord(k) && typeof k.id === 'number')
			.map((k) => ({ type: 1 as const, id: k.id, name: String(k.name).slice(0, 40) }))
			.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }))
			.slice(0, 200);
	} catch {
		return [];
	}
}

/** Wen kann dieses Konto sehen? Schüler selbst, Kinder (Elternkonto) oder Klassen */
async function findPeople(s: Session, username: string): Promise<UntisPerson[]> {
	const fromApp = await appPeople(s);
	if (fromApp?.length) return fromApp;
	const own: UntisPerson[] =
		s.personType === 5 && s.personId ? [{ type: 5, id: s.personId, name: username }] : [];
	return [...own, ...(await classes(s))];
}

/** Schule bei WebUntis suchen (wie in der Untis-App) */
export async function searchUntisSchools(query: string): Promise<UntisSchool[]> {
	const q = query.trim();
	if (q.length < 3) throw new FormError('Bitte mindestens drei Buchstaben eingeben.');
	let body: unknown;
	try {
		const res = await fetch(UNTIS_SCHOOLSEARCH_URL, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'user-agent': CLIENT },
			body: JSON.stringify({
				id: CLIENT,
				method: 'searchSchool',
				params: [{ search: q.slice(0, 80) }],
				jsonrpc: '2.0'
			}),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		body = res.ok ? await res.json() : null;
	} catch {
		body = null;
	}
	if (!isRecord(body)) {
		throw new FormError(
			'Die Schulsuche ist gerade nicht erreichbar. Fügt stattdessen die WebUntis-Adresse ein.'
		);
	}
	if (isRecord(body.error)) {
		throw new FormError(
			body.error.code === -6003
				? 'Zu viele Treffer – bitte genauer suchen (z. B. mit Ort).'
				: 'Die Schulsuche hat nichts gefunden.'
		);
	}
	const schools =
		isRecord(body.result) && Array.isArray(body.result.schools) ? body.result.schools : [];
	return schools
		.filter(
			(x): x is Record<string, unknown> =>
				isRecord(x) &&
				typeof x.server === 'string' &&
				typeof x.loginName === 'string' &&
				isUntisServer(x.server)
		)
		.slice(0, 12)
		.map((x) => ({
			server: String(x.server).toLowerCase(),
			school: String(x.loginName),
			name: String(x.displayName ?? x.loginName).slice(0, 120),
			address: typeof x.address === 'string' && x.address ? x.address.slice(0, 160) : null
		}));
}

export type UntisAccountView = {
	id: string;
	schoolName: string;
	username: string;
	people: UntisPerson[];
	lastError: string | null;
	syncedAt: Date | null;
};

export function listUntisAccounts(familyId: string) {
	return db
		.select()
		.from(untisAccounts)
		.where(eq(untisAccounts.familyId, familyId))
		.orderBy(untisAccounts.createdAt);
}

export function accountView(a: UntisAccount): UntisAccountView {
	return {
		id: a.id,
		schoolName: a.schoolName,
		username: a.username,
		people: a.people,
		lastError: a.lastError,
		syncedAt: a.syncedAt
	};
}

export function listUntisLinks(familyId: string) {
	return db.select().from(untisLinks).where(eq(untisLinks.familyId, familyId));
}

/** Mit WebUntis verbinden: anmelden, prüfen, wen das Konto sieht, und speichern */
export async function connectUntis(input: {
	familyId: string;
	server: string;
	school: string;
	schoolName: string;
	username: string;
	password: string;
}): Promise<UntisAccount> {
	const server = input.server.trim().toLowerCase();
	const school = input.school.trim();
	const username = input.username.trim();
	if (!school || school.length > 120) throw new FormError('Bitte die Schule angeben.');
	if (!username || username.length > 120) throw new FormError('Bitte den Benutzernamen angeben.');
	if (!input.password || input.password.length > 200) {
		throw new FormError('Bitte das Passwort angeben.');
	}
	if (!UNTIS_API_URL && !isUntisServer(server)) {
		throw new FormError('Bitte zuerst die Schule suchen oder die WebUntis-Adresse einfügen.');
	}
	const existing = await listUntisAccounts(input.familyId);
	const same = existing.find(
		(a) => a.server === server && a.school === school && a.username === username
	);
	if (!same && existing.length >= MAX_UNTIS_ACCOUNTS) {
		throw new FormError('Es sind schon genug Schulkonten verbunden.');
	}
	if (!connectLimiter.consume(input.familyId)) {
		throw new FormError('Zu viele Versuche. Bitte in einer Viertelstunde noch einmal.');
	}
	let people: UntisPerson[];
	try {
		const session = await login(server, school, username, input.password);
		try {
			people = await findPeople(session, username);
		} finally {
			await logout(session);
		}
	} catch (e) {
		throw new FormError(untisMessage(e));
	}
	if (!people.length) {
		throw new FormError('Angemeldet, aber WebUntis zeigt diesem Konto keinen Stundenplan.');
	}
	const values = {
		familyId: input.familyId,
		server,
		school,
		schoolName: input.schoolName.trim().slice(0, 120) || school,
		username,
		password: await encryptToken(input.password),
		people,
		lastError: null
	};
	const [row] = same
		? await db.update(untisAccounts).set(values).where(eq(untisAccounts.id, same.id)).returning()
		: await db.insert(untisAccounts).values(values).returning();
	publish(input.familyId, 'travel');
	return row;
}

export async function disconnectUntis(familyId: string, accountId: string) {
	await db
		.delete(untisAccounts)
		.where(and(eq(untisAccounts.id, accountId), eq(untisAccounts.familyId, familyId)));
	// Stunden ohne Zuordnung aufräumen
	await db
		.delete(schoolLessons)
		.where(
			and(
				eq(schoolLessons.familyId, familyId),
				sql`${schoolLessons.memberId} not in (select member_id from untis_links where family_id = ${familyId})`
			)
		);
	publish(familyId, 'travel');
}

/** Kind ↔ Schüler/Klasse zuordnen (leer: Zuordnung lösen) */
export async function linkUntis(
	familyId: string,
	accountId: string,
	memberId: string,
	personKey: string
) {
	const [member] = await db
		.select({ id: members.id, role: members.role })
		.from(members)
		.where(and(eq(members.id, memberId), eq(members.familyId, familyId)));
	if (!member) throw new FormError('Unbekanntes Familienmitglied.');
	if (!personKey) {
		await db.delete(untisLinks).where(eq(untisLinks.memberId, memberId));
		await db.delete(schoolLessons).where(eq(schoolLessons.memberId, memberId));
		publish(familyId, 'travel');
		return;
	}
	const [account] = await db
		.select()
		.from(untisAccounts)
		.where(and(eq(untisAccounts.id, accountId), eq(untisAccounts.familyId, familyId)));
	if (!account) throw new FormError('Schulkonto nicht gefunden.');
	const person = account.people.find((p) => `${p.type}:${p.id}` === personKey);
	if (!person) throw new FormError('Diesen Stundenplan kennt das Konto nicht.');
	const values = {
		familyId,
		accountId,
		elementType: person.type,
		elementId: person.id,
		elementName: person.name
	};
	await db
		.insert(untisLinks)
		.values({ memberId, ...values })
		.onConflictDoUpdate({ target: untisLinks.memberId, set: values });
	await db.delete(schoolLessons).where(eq(schoolLessons.memberId, memberId));
	await syncUntisAccount(account.id);
}

/** Stunden eines Zeitraums für die Familie */
export async function lessonsBetween(familyId: string, from: string, to: string) {
	const rows = await db
		.select()
		.from(schoolLessons)
		.where(
			and(
				eq(schoolLessons.familyId, familyId),
				gte(schoolLessons.day, from),
				lte(schoolLessons.day, to)
			)
		)
		.orderBy(schoolLessons.day, schoolLessons.start);
	const manual = await manualLessonsBetween(familyId, from, to);
	const fromUntis = rows.map((r): Lesson & { memberId: string } => ({
		memberId: r.memberId,
		key: r.key,
		day: r.day,
		start: r.start,
		end: r.end,
		period: r.period,
		subject: r.subject,
		subjectLong: r.subjectLong,
		room: r.room,
		teacher: r.teacher,
		status: r.status === 'cancelled' || r.status === 'changed' ? r.status : 'normal',
		note: r.note
	}));
	if (!manual.length) return fromUntis;
	return [...fromUntis, ...manual].sort(
		(a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start)
	);
}

/** Ein Konto abgleichen: anmelden, Raster und Stunden je Kind holen, ersetzen, abmelden */
export async function syncUntisAccount(accountId: string, now = new Date()): Promise<boolean> {
	const [account] = await db.select().from(untisAccounts).where(eq(untisAccounts.id, accountId));
	if (!account) return false;
	const [family] = await db.select().from(families).where(eq(families.id, account.familyId));
	if (!family) return false;
	const links = await db.select().from(untisLinks).where(eq(untisLinks.accountId, account.id));
	const today = todayFor(family, now);
	// Ab Montag dieser Woche, damit die Wochenansicht vollständig ist
	const from = addDays(today, 1 - isoWeekday(today));
	const until = addDays(today, SCHOOL_DAYS_AHEAD);
	let error: string | null = null;
	try {
		if (links.length) {
			const session = await login(
				account.server,
				account.school,
				account.username,
				await decryptToken(account.password)
			);
			try {
				const grid = await rpc<UntisTimegrid>(
					session.base,
					session.school,
					'getTimegridUnits',
					{},
					session.cookie
				).catch(() => [] as UntisTimegrid);
				for (const link of links) {
					const periods = await rpc<UntisPeriod[]>(
						session.base,
						session.school,
						'getTimetable',
						{
							options: {
								element: { id: link.elementId, type: link.elementType },
								startDate: toUntisDate(from),
								endDate: toUntisDate(until),
								showLsText: true,
								showSubstText: true,
								showInfo: true,
								klasseFields: ['id', 'name'],
								roomFields: ['id', 'name', 'longname'],
								subjectFields: ['id', 'name', 'longname'],
								teacherFields: ['id', 'name']
							}
						},
						session.cookie
					);
					const lessons = lessonsFromUntis(Array.isArray(periods) ? periods : [], grid);
					await db.transaction(async (tx) => {
						await tx.delete(schoolLessons).where(eq(schoolLessons.memberId, link.memberId));
						const seen = new Set<string>();
						const rows = lessons
							.filter((l) => l.day >= from && l.day <= until)
							.filter((l) => !seen.has(`${l.day}|${l.key}`) && !!seen.add(`${l.day}|${l.key}`))
							.slice(0, 800)
							.map((l) => ({ ...l, memberId: link.memberId, familyId: account.familyId }));
						if (rows.length) await tx.insert(schoolLessons).values(rows);
					});
				}
			} finally {
				await logout(session);
			}
		}
	} catch (e) {
		error = untisMessage(e);
	}
	await db
		.update(untisAccounts)
		.set({ syncedAt: now, lastError: error })
		.where(eq(untisAccounts.id, account.id));
	publish(account.familyId, 'travel');
	if (!error) {
		await sendSchoolNotices(family, now);
		await watchEmptyPlans(family, links, today, until);
	}
	return !error;
}

/**
 * Untis-Wächter: Kommt für ein zugeordnetes Kind an mehreren Schultagen keine einzige Stunde,
 * stimmt meist die Zuordnung nicht mehr (neue Klasse, neues Schuljahr). Einmal je Woche melden.
 */
async function watchEmptyPlans(
	family: Family,
	links: { memberId: string }[],
	from: string,
	to: string
) {
	if (!links.length) return;
	const isFree = await freeDays(family);
	const days: string[] = [];
	for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
	const lessons = await lessonsBetween(family.id, from, to);
	for (const link of links) {
		const mine = lessons.filter((l) => l.memberId === link.memberId);
		if (!planLooksEmpty(mine, days, isFree)) continue;
		const [child] = await db
			.select({ displayName: members.displayName })
			.from(members)
			.where(eq(members.id, link.memberId));
		if (!child) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({
				familyId: family.id,
				key: `untis-empty:${link.memberId}:${addDays(from, 1 - isoWeekday(from))}`
			})
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'travel',
				title: `📭 Kein Stundenplan für ${child.displayName}`,
				body: 'WebUntis liefert für die nächsten Schultage keine Stunden. Nach einem Klassen- oder Schulwechsel bitte unter Stundenplan neu zuordnen.',
				url: '/app/school',
				tag: `untis-empty-${link.memberId}`
			}
		);
	}
}

let syncing = false;

/** Fällige Konten abgleichen (läuft mit den Erinnerungen) */
export async function syncSchools(now = new Date()) {
	if (syncing) return;
	syncing = true;
	try {
		await syncDue(now);
	} finally {
		syncing = false;
	}
}

async function syncDue(now: Date) {
	const due = await db
		.select({ id: untisAccounts.id, syncedAt: untisAccounts.syncedAt, timezone: families.timezone })
		.from(untisAccounts)
		.innerJoin(families, eq(families.id, untisAccounts.familyId))
		.where(
			and(
				isNull(families.disabledAt),
				inArray(untisAccounts.id, db.selectDistinct({ id: untisLinks.accountId }).from(untisLinks))
			)
		);
	for (const a of due) {
		const h = hourIn(now, a.timezone);
		const every = h >= 6 && h < 20 ? SYNC_DAY_MS : SYNC_NIGHT_MS;
		if (a.syncedAt && now.getTime() - a.syncedAt.getTime() < every) continue;
		await syncUntisAccount(a.id, now);
	}
}

/**
 * Änderungen für heute (noch kommende Stunden) und morgen an die Eltern melden – einmal je
 * Stand: kommt später noch ein Ausfall dazu, gibt es eine neue Mitteilung mit allem.
 * Nachts (Nachtruhe der Familie) wird nichts verschickt.
 */
export async function sendSchoolNotices(
	family: Pick<Family, 'id' | 'timezone' | 'nightStart' | 'nightEnd'>,
	now = new Date()
) {
	if (isNightHour(hourIn(now, family.timezone), family.nightStart, family.nightEnd)) return 0;
	const today = todayFor(family, now);
	const tomorrow = addDays(today, 1);
	const [links, people, lessons] = await Promise.all([
		listUntisLinks(family.id),
		db
			.select({ id: members.id, displayName: members.displayName, role: members.role })
			.from(members)
			.where(eq(members.familyId, family.id)),
		lessonsBetween(family.id, today, tomorrow)
	]);
	const nowHm = localTime(now, family.timezone);
	const parents = people.filter((p) => p.role === 'parent').map((p) => p.id);
	let sent = 0;
	for (const link of links) {
		const child = people.find((p) => p.id === link.memberId);
		if (!child) continue;
		for (const day of [today, tomorrow]) {
			const mine = lessons.filter(
				(l) => l.memberId === link.memberId && (day !== today || l.end > nowHm)
			);
			const summary = schoolDay(mine, day);
			if (!summary || !isUnusual(summary)) continue;
			const text = schoolDayText(summary);
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `school:${link.memberId}:${day}:${hash(text)}` })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			sent++;
			notify(
				{ familyId: family.id, memberIds: parents },
				{
					kind: 'travel',
					title: `🎒 ${child.displayName} ${day === today ? 'heute' : 'morgen'}`,
					body: text,
					url: '/app/school',
					tag: `school-${link.memberId}-${day}`
				}
			);
		}
	}
	return sent;
}

function hash(text: string): string {
	let h = 0;
	for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
	return (h >>> 0).toString(36);
}
