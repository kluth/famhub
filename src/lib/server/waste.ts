/** Müllabfuhr: iCal-Abfuhrkalender, feste Rhythmen, Hinweis am Vorabend. */
import { and, asc, eq, gte, isNotNull, isNull, lt, lte, or } from 'drizzle-orm';
import { DAILY_NOTICE_HOUR } from '$app/env/private';
import { db } from './db/index.js';
import { advanceDutyTurns, dutiesFor, dutySentence } from './waste-duty.js';
import { families, noticeLog, wasteRules, wastePickups, type Family } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { fetchPublicText, normalizeFeedUrl } from './safe-fetch.js';
import { todayFor } from './today.js';
import { FormError, raw } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import { parseIcs } from '#lib/ical.js';
import { isValidDate } from '#lib/special-days.js';
import { hourIn } from '#lib/time.js';
import { holidayName } from '#lib/holidays.js';
import {
	WASTE_INTERVALS,
	WASTE_TYPE_KEYS,
	classifyWaste,
	mergePickups,
	ruleDates,
	shiftForHolidays,
	wasteNotice,
	type Pickup,
	type WasteType
} from '#lib/waste.js';

const UUID = /^[0-9a-f-]{36}$/i;
const HOUR = 60 * 60 * 1000;
/** So oft wird der Abfuhrkalender neu geladen */
const REFRESH_MS = 12 * HOUR;
/** So weit in die Zukunft werden Termine gespeichert */
const HORIZON_DAYS = 400;

type FamilyRef = Pick<Family, 'id' | 'timezone'>;

export function listRules(familyId: string) {
	return db
		.select({
			id: wasteRules.id,
			type: wasteRules.type,
			startDate: wasteRules.startDate,
			intervalWeeks: wasteRules.intervalWeeks,
			label: wasteRules.label
		})
		.from(wasteRules)
		.where(eq(wasteRules.familyId, familyId))
		.orderBy(asc(wasteRules.createdAt));
}

/** Alle Abholungen von `from` bis `to` – aus dem Kalender und den festen Rhythmen. */
export async function pickupsBetween(
	familyId: string,
	from: string,
	to: string
): Promise<Pickup[]> {
	const [stored, rules, [family]] = await Promise.all([
		db
			.select({ date: wastePickups.date, type: wastePickups.type, label: wastePickups.label })
			.from(wastePickups)
			.where(
				and(
					eq(wastePickups.familyId, familyId),
					gte(wastePickups.date, from),
					lte(wastePickups.date, to)
				)
			),
		listRules(familyId),
		db
			.select({ state: families.state, wasteShift: families.wasteShift })
			.from(families)
			.where(eq(families.id, familyId))
	]);
	// Feiertage schieben feste Rhythmen (nicht den Abfuhrkalender, der kennt sie schon)
	const shift =
		family?.wasteShift && family.state
			? (date: string) => shiftForHolidays(date, (d) => !!holidayName(d, family.state))
			: (date: string) => date;
	const fromRules = rules.flatMap((r) =>
		ruleDates(r, addDays(from, -6), to)
			.map((date) => (r.intervalWeeks === 0 ? date : shift(date)))
			.filter((date) => date >= from && date <= to)
			.map((date) => ({ date, type: r.type, label: r.label ?? '' }))
	);
	return mergePickups([...stored, ...fromRules]);
}

/** Lädt den iCal-Kalender und ersetzt die gespeicherten Termine. */
export async function syncWasteFeed(family: FamilyRef & Pick<Family, 'wasteIcalUrl'>) {
	if (!family.wasteIcalUrl) return 0;
	const today = todayFor(family);
	try {
		const text = await fetchPublicText(family.wasteIcalUrl, { accept: 'text/calendar' });
		if (!/BEGIN:VCALENDAR/i.test(text)) {
			throw new FormError('Unter der Adresse liegt kein Kalender (iCal/ICS).');
		}
		const occurrences = parseIcs(text, {
			from: addDays(today, -7),
			to: addDays(today, HORIZON_DAYS),
			timeZone: family.timezone
		});
		const rows = mergePickups(
			occurrences.map((o) => ({
				date: o.date,
				type: classifyWaste(o.summary),
				label: o.summary.slice(0, 80)
			}))
		).map((p) => ({ familyId: family.id, ...p }));
		await db.transaction(async (tx) => {
			await tx.delete(wastePickups).where(eq(wastePickups.familyId, family.id));
			for (let i = 0; i < rows.length; i += 500) {
				await tx.insert(wastePickups).values(rows.slice(i, i + 500));
			}
			await tx
				.update(families)
				.set({ wasteSyncedAt: new Date(), wasteError: null })
				.where(eq(families.id, family.id));
		});
		publish(family.id, 'calendar');
		return rows.length;
	} catch (e) {
		const message = e instanceof FormError ? e.message : 'Unbekannter Fehler beim Laden.';
		await db
			.update(families)
			.set({ wasteSyncedAt: new Date(), wasteError: message })
			.where(eq(families.id, family.id));
		throw e instanceof FormError ? e : new FormError(message);
	}
}

/**
 * Speichert die Kalender-Adresse – aber erst, wenn sie sich laden lässt.
 * Leere Eingabe entfernt den Kalender samt Terminen.
 */
export async function setWasteFeed(family: FamilyRef, input: string) {
	if (!input.trim()) {
		await db.delete(wastePickups).where(eq(wastePickups.familyId, family.id));
		await db
			.update(families)
			.set({ wasteIcalUrl: null, wasteSyncedAt: null, wasteError: null })
			.where(eq(families.id, family.id));
		publish(family.id, 'calendar');
		return null;
	}
	const url = normalizeFeedUrl(input).href;
	const count = await syncWasteFeed({ ...family, wasteIcalUrl: url });
	await db.update(families).set({ wasteIcalUrl: url }).where(eq(families.id, family.id));
	return count;
}

/** Hintergrund: Kalender regelmäßig neu laden. Fehler landen in `waste_error`. */
export async function refreshWasteFeeds(now = new Date()) {
	const due = await db
		.select()
		.from(families)
		.where(
			and(
				isNull(families.disabledAt),
				isNotNull(families.wasteIcalUrl),
				or(
					isNull(families.wasteSyncedAt),
					lt(families.wasteSyncedAt, new Date(now.getTime() - REFRESH_MS))
				)
			)
		);
	for (const family of due) {
		await syncWasteFeed(family).catch(() => undefined);
	}
	return due.length;
}

export function parseRuleForm(form: FormData) {
	const type = raw(form, 'type') as WasteType;
	if (!WASTE_TYPE_KEYS.includes(type)) throw new FormError('Bitte die Müllart auswählen.');
	const startDate = raw(form, 'startDate');
	if (!isValidDate(startDate)) throw new FormError('Bitte den nächsten Abholtag angeben.');
	const intervalWeeks = Number(raw(form, 'intervalWeeks'));
	if (intervalWeeks !== 0 && !(WASTE_INTERVALS as readonly number[]).includes(intervalWeeks)) {
		throw new FormError('Bitte den Rhythmus auswählen.');
	}
	const label = raw(form, 'label').trim().slice(0, 40) || null;
	return { type, startDate, intervalWeeks, label };
}

export async function addRule(familyId: string, input: ReturnType<typeof parseRuleForm>) {
	await db.insert(wasteRules).values({ familyId, ...input });
	publish(familyId, 'calendar');
}

export async function deleteRule(familyId: string, id: string) {
	if (!UUID.test(id)) return;
	await db.delete(wasteRules).where(and(eq(wasteRules.familyId, familyId), eq(wasteRules.id, id)));
	publish(familyId, 'calendar');
}

/** Am Vorabend (ab DAILY_NOTICE_HOUR): „🟡 Morgen: Gelber Sack“ – einmal pro Tag und Familie. */
export async function sendWasteNotices(now = new Date()) {
	const list = await db
		.select({ id: families.id, timezone: families.timezone })
		.from(families)
		.where(isNull(families.disabledAt));
	let sent = 0;
	for (const family of list) {
		// Am Abholtag selbst: in der Müll-Reihe ist danach die/der Nächste dran (einmal pro Tag)
		const today = todayFor(family, now);
		const todays = await pickupsBetween(family.id, today, today);
		if (todays.length) {
			const [first] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `waste-duty:${today}` })
				.onConflictDoNothing()
				.returning();
			if (first)
				await advanceDutyTurns(
					family.id,
					await dutiesFor(
						family.id,
						todays.map((p) => p.type),
						today
					),
					today
				);
		}
		if (hourIn(now, family.timezone) < DAILY_NOTICE_HOUR) continue;
		const tomorrow = addDays(today, 1);
		const pickups = await pickupsBetween(family.id, tomorrow, tomorrow);
		if (pickups.length === 0) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `waste:${tomorrow}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		sent++;
		const notice = wasteNotice(pickups);
		const duty = dutySentence(
			await dutiesFor(
				family.id,
				pickups.map((p) => p.type),
				tomorrow
			)
		);
		notify(
			{ familyId: family.id },
			{
				kind: 'waste',
				...notice,
				body: duty ? `${notice.body} ${duty}` : notice.body,
				url: '/app/waste',
				tag: 'waste'
			}
		);
	}
	return sent;
}
