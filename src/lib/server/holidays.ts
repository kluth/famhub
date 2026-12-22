/**
 * Schulferien je Bundesland: von OpenHolidays geladen und in der Datenbank zwischengespeichert,
 * damit das Tablet auch ohne Internet weiß, wann Ferien sind. Feiertage rechnet holidays.ts selbst.
 */
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR, SCHOOL_HOLIDAYS_API_URL } from '$app/env/private';
import { db } from './db/index.js';
import { families, noticeLog, schoolHolidays } from './db/schema.js';
import { getSetting, setSetting } from './settings.js';
import { notify } from './notify.js';
import { todayFor } from './today.js';
import { hourIn } from '#lib/time.js';
import { headsUp, isState, parseSchoolHolidays, type SchoolHoliday } from '#lib/holidays.js';

const DAY = 24 * 60 * 60 * 1000;
/** So oft neu laden; die Daten ändern sich selten */
const REFRESH_AFTER = 7 * DAY;
/** Nach einem Fehler nicht gleich wieder versuchen */
const RETRY_AFTER = 6 * 60 * 60 * 1000;

const fetchedKey = (state: string) => `school-holidays:${state}`;
const failedAt = new Map<string, number>();

export async function schoolHolidaysFor(state: string | null): Promise<SchoolHoliday[]> {
	if (!state) return [];
	return db
		.select({ name: schoolHolidays.name, start: schoolHolidays.start, end: schoolHolidays.end })
		.from(schoolHolidays)
		.where(eq(schoolHolidays.state, state))
		.orderBy(schoolHolidays.start);
}

/** Wann zuletzt geladen (null: noch nie) */
export async function holidaysFetchedAt(state: string): Promise<Date | null> {
	const value = await getSetting(fetchedKey(state));
	return value ? new Date(value) : null;
}

/** Lädt Ferien vom 1.1. dieses Jahres bis Ende nächsten Jahres. Wirft bei Fehlern. */
export async function refreshSchoolHolidays(state: string, now = new Date()): Promise<number> {
	if (!isState(state)) throw new Error(`Unbekanntes Bundesland ${state}`);
	const year = now.getUTCFullYear();
	const url = new URL(`${SCHOOL_HOLIDAYS_API_URL.replace(/\/$/, '')}/SchoolHolidays`);
	url.searchParams.set('countryIsoCode', 'DE');
	url.searchParams.set('subdivisionCode', state);
	url.searchParams.set('languageIsoCode', 'DE');
	url.searchParams.set('validFrom', `${year}-01-01`);
	url.searchParams.set('validTo', `${year + 1}-12-31`);
	const res = await fetch(url, {
		headers: { accept: 'application/json' },
		signal: AbortSignal.timeout(10_000)
	});
	if (!res.ok) throw new Error(`OpenHolidays antwortet ${res.status}`);
	const list = parseSchoolHolidays(await res.json());
	await db.transaction(async (tx) => {
		await tx.delete(schoolHolidays).where(eq(schoolHolidays.state, state));
		if (list.length) {
			await tx
				.insert(schoolHolidays)
				.values(list.map((h) => ({ state, ...h })))
				.onConflictDoNothing();
		}
	});
	await setSetting(fetchedKey(state), now.toISOString());
	failedAt.delete(state);
	return list.length;
}

/** Stündlich: Bundesländer der Familien neu laden, wenn die Daten älter als eine Woche sind */
export async function refreshStaleHolidays(now = new Date()) {
	const rows = await db
		.selectDistinct({ state: families.state })
		.from(families)
		.where(and(isNotNull(families.state), isNull(families.disabledAt)));
	for (const { state } of rows) {
		if (!state || !isState(state)) continue;
		const last = await holidaysFetchedAt(state);
		if (last && now.getTime() - last.getTime() < REFRESH_AFTER) continue;
		if (now.getTime() - (failedAt.get(state) ?? 0) < RETRY_AFTER) continue;
		try {
			await refreshSchoolHolidays(state, now);
		} catch (e) {
			failedAt.set(state, now.getTime());
			console.warn('Schulferien konnten nicht geladen werden', state, e);
		}
	}
}

/** Am Abend: Eltern sechs Wochen vor den Ferien erinnern (Betreuung, Urlaub) */
export async function sendHolidayHeadsUp(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone, state: families.state })
		.from(families)
		.where(and(isNull(families.disabledAt), isNotNull(families.state)));
	let sent = 0;
	for (const family of list) {
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const notice = headsUp(todayFor(family, now), await schoolHolidaysFor(family.state));
		if (!notice) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `holiday:${notice.holiday.start}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		sent++;
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'orga',
				title: notice.title,
				body: notice.body,
				url: '/app/calendar',
				tag: `holiday-${notice.holiday.start}`
			}
		);
	}
	return sent;
}
