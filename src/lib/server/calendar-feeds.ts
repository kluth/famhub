/**
 * Kalender-Abos (P16): Outlook, Dienstplan-App oder Schule per iCal/ICS-Adresse, je Person.
 * Nur lesen; wahlweise mit allen Details oder nur als „belegt“. Läuft regelmäßig im Hintergrund.
 */
import { and, eq, isNotNull, isNull, lt, notInArray, or } from 'drizzle-orm';
import { db } from './db/index.js';
import { calendars, events, families, members, type Family } from './db/schema.js';
import { publish } from './events.js';
import { fetchPublicText, normalizeFeedUrl } from './safe-fetch.js';
import { todayFor } from './today.js';
import { FormError, raw } from './validation.js';
import { addDays } from '#lib/chores/schedule.js';
import {
	FEED_HORIZON_DAYS,
	isFeedMode,
	maskEvent,
	parseFeed,
	type FeedMode
} from '#lib/ics-events.js';

const UUID = /^[0-9a-f-]{36}$/i;
export const MAX_FEEDS = 12;
const REFRESH_MS = 2 * 3600_000;
const FALLBACK_COLOR = '#64748b';

type FamilyRef = Pick<Family, 'id' | 'timezone'>;
type Feed = typeof calendars.$inferSelect;

/** Abos einer Familie – ohne Adresse (die ist ein Geheimnis wie ein Passwort) */
export async function listFeeds(familyId: string) {
	const rows = await db
		.select()
		.from(calendars)
		.where(and(eq(calendars.familyId, familyId), isNotNull(calendars.icsUrl)));
	return rows.map((c) => ({
		id: c.id,
		name: c.name,
		color: c.color,
		memberId: c.memberId,
		mode: isFeedMode(c.icsMode) ? c.icsMode : 'full',
		host: hostOf(c.icsUrl),
		syncedAt: c.icsSyncedAt,
		error: c.icsError
	}));
}

function hostOf(url: string | null): string {
	try {
		return url ? new URL(url).host : '';
	} catch {
		return '';
	}
}

/** Lädt ein Abo und gleicht seine Termine ab. Gibt die Zahl der Termine zurück. */
export async function syncFeed(family: FamilyRef, feed: Feed): Promise<number> {
	if (!feed.icsUrl) return 0;
	const today = todayFor(family);
	try {
		const text = await fetchPublicText(feed.icsUrl, {
			accept: 'text/calendar',
			maxBytes: 4 * 1024 * 1024
		});
		if (!/BEGIN:VCALENDAR/i.test(text)) {
			throw new FormError('Unter der Adresse liegt kein Kalender (iCal/ICS).', 'url');
		}
		const mode: FeedMode = isFeedMode(feed.icsMode) ? feed.icsMode : 'full';
		const list = parseFeed(text, {
			from: addDays(today, -14),
			to: addDays(today, FEED_HORIZON_DAYS),
			timeZone: family.timezone
		}).map((e) => maskEvent(e, mode));
		const memberIds = feed.memberId ? [feed.memberId] : [];
		await db.transaction(async (tx) => {
			for (const e of list) {
				const values = {
					title: e.title,
					location: e.location,
					description: null,
					allDay: e.allDay,
					startDate: e.startDate,
					endDate: e.endDate,
					startAt: e.startAt,
					endAt: e.endAt,
					memberIds,
					recurring: e.recurring,
					updatedAt: new Date()
				};
				await tx
					.insert(events)
					.values({
						familyId: family.id,
						calendarId: feed.id,
						googleEventId: e.key,
						...values
					})
					.onConflictDoUpdate({
						target: [events.calendarId, events.googleEventId],
						set: values
					});
			}
			// Was der Kalender nicht mehr enthält, fällt weg
			const keys = list.map((e) => e.key);
			await tx
				.delete(events)
				.where(
					and(
						eq(events.calendarId, feed.id),
						keys.length ? notInArray(events.googleEventId, keys) : undefined
					)
				);
			await tx
				.update(calendars)
				.set({ icsSyncedAt: new Date(), icsError: null })
				.where(eq(calendars.id, feed.id));
		});
		publish(family.id, 'calendar');
		return list.length;
	} catch (e) {
		const message = e instanceof FormError ? e.message : 'Unbekannter Fehler beim Laden.';
		await db
			.update(calendars)
			.set({ icsSyncedAt: new Date(), icsError: message })
			.where(eq(calendars.id, feed.id));
		throw e instanceof FormError ? e : new FormError(message);
	}
}

/** Neues Abo: erst laden, dann speichern – eine falsche Adresse bleibt nicht liegen */
export async function addFeed(family: FamilyRef, form: FormData) {
	const name = raw(form, 'name').replace(/\s+/g, ' ').trim().slice(0, 60);
	const memberId = raw(form, 'memberId');
	const mode = raw(form, 'mode') || 'full';
	if (!name) throw new FormError('Bitte einen Namen angeben.', 'name');
	if (!isFeedMode(mode)) throw new FormError('Unbekannte Anzeige.', 'mode');
	const url = normalizeFeedUrl(raw(form, 'url')).href;
	const existing = await listFeeds(family.id);
	if (existing.length >= MAX_FEEDS) throw new FormError(`Höchstens ${MAX_FEEDS} Abos.`);
	let color = FALLBACK_COLOR;
	if (memberId) {
		if (!UUID.test(memberId)) throw new FormError('Unbekannte Person.', 'memberId');
		const [m] = await db
			.select({ color: members.color })
			.from(members)
			.where(and(eq(members.id, memberId), eq(members.familyId, family.id)));
		if (!m) throw new FormError('Unbekannte Person.', 'memberId');
		color = m.color;
	}
	const [feed] = await db
		.insert(calendars)
		.values({
			familyId: family.id,
			name,
			color,
			memberId: memberId || null,
			writable: false,
			icsUrl: url,
			icsMode: mode
		})
		.returning();
	try {
		return { count: await syncFeed(family, feed), name };
	} catch (e) {
		await db.delete(calendars).where(eq(calendars.id, feed.id));
		throw e;
	}
}

async function ownFeed(familyId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [feed] = await db
		.select()
		.from(calendars)
		.where(
			and(eq(calendars.id, id), eq(calendars.familyId, familyId), isNotNull(calendars.icsUrl))
		);
	return feed ?? null;
}

export async function refreshFeed(family: FamilyRef, id: string) {
	const feed = await ownFeed(family.id, id);
	if (!feed) throw new FormError('Abo nicht gefunden.');
	return syncFeed(family, feed);
}

/** Anzeige ändern (alle Details ↔ nur belegt) – lädt sofort neu */
export async function setFeedMode(family: FamilyRef, id: string, mode: string) {
	if (!isFeedMode(mode)) throw new FormError('Unbekannte Anzeige.');
	const feed = await ownFeed(family.id, id);
	if (!feed) throw new FormError('Abo nicht gefunden.');
	await db.update(calendars).set({ icsMode: mode }).where(eq(calendars.id, feed.id));
	return syncFeed(family, { ...feed, icsMode: mode });
}

export async function removeFeed(familyId: string, id: string) {
	const feed = await ownFeed(familyId, id);
	if (!feed) return;
	await db.delete(calendars).where(eq(calendars.id, feed.id));
	publish(familyId, 'calendar');
}

/** Hintergrund: Abos alle zwei Stunden neu laden; Fehler landen am Abo */
export async function refreshFeeds(now = new Date()) {
	const due = await db
		.select({ feed: calendars, timezone: families.timezone })
		.from(calendars)
		.innerJoin(families, eq(families.id, calendars.familyId))
		.where(
			and(
				isNull(families.disabledAt),
				isNotNull(calendars.icsUrl),
				or(
					isNull(calendars.icsSyncedAt),
					lt(calendars.icsSyncedAt, new Date(now.getTime() - REFRESH_MS))
				)
			)
		);
	for (const { feed, timezone } of due) {
		await syncFeed({ id: feed.familyId, timezone }, feed).catch(() => undefined);
	}
	return due.length;
}
