import { and, eq, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	calendars,
	eventTrash,
	events,
	families,
	googleAccounts,
	type Calendar
} from './db/schema.js';
import { publish } from './events.js';
import { ensureLocalCalendar, trashCopy } from './calendar.js';
import { GoogleClient, type GoogleCalendarEntry } from './google/api.js';
import { fromGoogle, toGoogle } from './google/map.js';
import { DEFAULT_SYNC_MINUTES, getGoogleConfig } from './google/config.js';
import { GoogleAuthError } from './google/oauth.js';
import { COLORS } from '#lib/profile.js';

const DAY = 86_400_000;
/** Zeitfenster, das mit Google abgeglichen wird */
export const SYNC_PAST_DAYS = 30;
export const SYNC_FUTURE_DAYS = 365;

/** Pro Konto läuft immer nur ein Abgleich; weitere Anfragen hängen sich an. */
const queue = new Map<string, Promise<void>>();

export function syncAccount(accountId: string, opts: { pull?: boolean } = {}): Promise<void> {
	const previous = queue.get(accountId) ?? Promise.resolve();
	const next = previous
		.catch(() => undefined)
		.then(() => runSync(accountId, opts.pull ?? true))
		.finally(() => {
			if (queue.get(accountId) === next) queue.delete(accountId);
		});
	queue.set(accountId, next);
	return next;
}

/** Nach lokalen Änderungen: im Hintergrund zu Google schicken. */
export function pushSoon(accountId: string | null) {
	if (!accountId) return;
	syncAccount(accountId, { pull: false }).catch((e: unknown) =>
		console.error('Kalender-Push fehlgeschlagen', e)
	);
}

function colorFor(entry: GoogleCalendarEntry, index: number) {
	return /^#[0-9a-f]{6}$/i.test(entry.backgroundColor ?? '')
		? entry.backgroundColor!.toLowerCase()
		: COLORS[index % COLORS.length];
}

/** Kalenderliste des Kontos übernehmen (neue anlegen, Namen/Rechte aktualisieren). */
export async function importCalendars(accountId: string) {
	const [account] = await db.select().from(googleAccounts).where(eq(googleAccounts.id, accountId));
	if (!account) return;
	const entries = (await new GoogleClient(account).listCalendars()).filter(
		(c) => c.accessRole !== 'freeBusyReader'
	);
	const existing = await db.select().from(calendars).where(eq(calendars.accountId, accountId));
	for (const [i, entry] of entries.entries()) {
		const writable = entry.accessRole === 'owner' || entry.accessRole === 'writer';
		const name = entry.summaryOverride || entry.summary || entry.id;
		const found = existing.find((c) => c.googleCalendarId === entry.id);
		if (found) {
			await db
				.update(calendars)
				.set({ name, writable, ...(writable ? {} : { isDefault: false }) })
				.where(eq(calendars.id, found.id));
		} else {
			await db.insert(calendars).values({
				familyId: account.familyId,
				accountId,
				googleCalendarId: entry.id,
				name,
				color: colorFor(entry, i),
				// Hauptkalender gehört dem verbindenden Elternteil und wird sofort abgeglichen
				memberId: entry.primary ? account.memberId : null,
				syncEnabled: !!entry.primary,
				writable,
				isDefault: false
			});
		}
	}
	// Kalender, die es bei Google nicht mehr gibt, entfernen – ältere Termine bleiben im Familienkalender
	const gone = existing.filter((c) => !entries.some((e) => e.id === c.googleCalendarId));
	if (gone.length) {
		await archiveOldEvents(
			account.familyId,
			gone.map((c) => c.id)
		);
		await db.delete(calendars).where(
			inArray(
				calendars.id,
				gone.map((c) => c.id)
			)
		);
	}
	publish(account.familyId, 'calendar');
}

async function pushPending(client: GoogleClient, cal: Calendar, timeZone: string) {
	const pending = await db
		.select()
		.from(events)
		.where(
			and(eq(events.calendarId, cal.id), or(eq(events.dirty, true), isNotNull(events.deletedAt)))
		);
	let changed = false;
	for (const e of pending) {
		const googleId = cal.googleCalendarId!;
		if (e.deletedAt) {
			if (e.googleEventId) await client.deleteEvent(googleId, e.googleEventId);
			await db.delete(events).where(eq(events.id, e.id));
		} else if (!cal.writable) {
			// Kalender ist (inzwischen) schreibgeschützt: lokale Änderung verwerfen, Google gewinnt
			await db.update(events).set({ dirty: false, etag: null }).where(eq(events.id, e.id));
		} else if (!e.googleEventId) {
			const created = await client.insertEvent(googleId, toGoogle(e, timeZone));
			await db
				.update(events)
				.set({ googleEventId: created.id, etag: created.etag ?? null, dirty: false })
				.where(eq(events.id, e.id));
		} else {
			const updated = await client.patchEvent(googleId, e.googleEventId, toGoogle(e, timeZone));
			await db
				.update(events)
				.set({ etag: updated.etag ?? null, dirty: false })
				.where(eq(events.id, e.id));
		}
		changed = true;
	}
	return changed;
}

async function pullWindow(client: GoogleClient, cal: Calendar, familyId: string, timeZone: string) {
	const now = Date.now();
	const min = new Date(now - SYNC_PAST_DAYS * DAY);
	const max = new Date(now + SYNC_FUTURE_DAYS * DAY);
	const remote = await client.listEvents(cal.googleCalendarId!, min, max);
	const local = await db.select().from(events).where(eq(events.calendarId, cal.id));
	const byGoogleId = new Map(
		local.filter((e) => e.googleEventId).map((e) => [e.googleEventId!, e])
	);
	const seen = new Set<string>();
	let changed = false;

	for (const g of remote) {
		const fields = fromGoogle(g, timeZone);
		if (!fields) continue;
		seen.add(g.id);
		const row = byGoogleId.get(g.id);
		if (row) {
			// Lokale, noch nicht übertragene Änderungen haben Vorrang
			if (row.dirty || row.deletedAt || (row.etag && row.etag === g.etag)) continue;
			await db
				.update(events)
				.set({
					...fields,
					etag: g.etag ?? null,
					updatedAt: new Date(),
					// Verschobene Termine werden erneut erinnert
					...(row.startAt.getTime() !== fields.startAt.getTime() ? { reminderSentAt: null } : {})
				})
				.where(eq(events.id, row.id));
		} else {
			await db
				.insert(events)
				.values({
					familyId,
					calendarId: cal.id,
					googleEventId: g.id,
					etag: g.etag ?? null,
					...fields
				})
				.onConflictDoNothing();
		}
		changed = true;
	}

	// Bei Google gelöscht: lokal entfernen (nur im abgeglichenen Zeitfenster)
	const removed = local.filter(
		(e) =>
			e.googleEventId &&
			!seen.has(e.googleEventId) &&
			!e.dirty &&
			!e.deletedAt &&
			e.startAt < max &&
			e.endAt > min
	);
	if (removed.length) {
		// Im Papierkorb nachsehen können, was bei Google verschwunden ist
		await db.insert(eventTrash).values(
			removed.map((e) => ({
				familyId: e.familyId,
				calendarId: e.calendarId,
				title: e.title,
				event: trashCopy(e),
				source: 'google'
			}))
		);
		await db.delete(events).where(
			inArray(
				events.id,
				removed.map((e) => e.id)
			)
		);
		changed = true;
	}
	return changed;
}

async function runSync(accountId: string, pull: boolean) {
	const [row] = await db
		.select({ account: googleAccounts, timezone: families.timezone })
		.from(googleAccounts)
		.innerJoin(families, eq(families.id, googleAccounts.familyId))
		.where(eq(googleAccounts.id, accountId));
	if (!row) return;
	const { account, timezone } = row;
	const client = new GoogleClient(account);
	let changed = false;
	try {
		const cals = await db
			.select()
			.from(calendars)
			.where(and(eq(calendars.accountId, accountId), isNotNull(calendars.googleCalendarId)));
		for (const cal of cals) {
			changed = (await pushPending(client, cal, timezone)) || changed;
		}
		if (pull) {
			for (const cal of cals.filter((c) => c.syncEnabled)) {
				changed = (await pullWindow(client, cal, account.familyId, timezone)) || changed;
			}
		}
		await db
			.update(googleAccounts)
			.set({ lastError: null, ...(pull ? { lastSyncAt: new Date() } : {}) })
			.where(eq(googleAccounts.id, accountId));
	} catch (e) {
		const message =
			e instanceof GoogleAuthError ? e.message : `Abgleich fehlgeschlagen: ${(e as Error).message}`;
		await db
			.update(googleAccounts)
			.set({ lastError: message })
			.where(eq(googleAccounts.id, accountId));
		changed = true;
		if (!(e instanceof GoogleAuthError)) console.error('Kalender-Abgleich', accountId, e);
	}
	if (changed) publish(account.familyId, 'calendar');
}

/** Alle Konten nacheinander abgleichen. */
export async function syncAll() {
	const accounts = await db.select({ id: googleAccounts.id }).from(googleAccounts);
	for (const a of accounts) await syncAccount(a.id);
}

let timer: ReturnType<typeof setTimeout> | null = null;

function schedule(ms: number) {
	if (timer) clearTimeout(timer);
	timer = setTimeout(() => void tick(), ms);
	timer.unref();
}

/** Ein Durchgang: alle Konten abgleichen, dann im eingestellten Abstand wieder. */
async function tick() {
	let minutes = DEFAULT_SYNC_MINUTES;
	try {
		const config = await getGoogleConfig();
		if (config) {
			minutes = config.syncMinutes;
			await syncAll();
		}
	} catch (e) {
		console.error('Kalender-Abgleich', e);
	}
	schedule(minutes * 60_000);
}

/** Läuft immer; ohne Google-Zugang passiert dabei nichts. */
export function startCalendarSync() {
	if (timer) return;
	schedule(5_000);
}

/** Nach dem Ändern des Abstands in der Server-Administration: neu takten. */
export async function rescheduleCalendarSync() {
	const config = await getGoogleConfig();
	schedule((config?.syncMinutes ?? DEFAULT_SYNC_MINUTES) * 60_000);
}

/**
 * Vor dem Trennen oder Abschalten: Termine, die älter sind als das Abgleich-Fenster, in den
 * Familienkalender retten. Google holt beim Neuverbinden nur die letzten SYNC_PAST_DAYS Tage –
 * sonst wären „Heute vor einem Jahr“ und der Jahresrückblick leer. Jüngere Termine kommen beim
 * nächsten Abgleich wieder (und würden sonst doppelt erscheinen).
 */
export async function archiveOldEvents(familyId: string, calendarIds: string[], now = new Date()) {
	if (!calendarIds.length) return 0;
	const local = await ensureLocalCalendar(familyId);
	const cutoff = new Date(now.getTime() - SYNC_PAST_DAYS * DAY);
	const moved = await db
		.update(events)
		.set({ calendarId: local.id, googleEventId: null, etag: null, dirty: false, recurring: false })
		.where(
			and(
				eq(events.familyId, familyId),
				inArray(events.calendarId, calendarIds),
				lt(events.endAt, cutoff),
				isNull(events.deletedAt)
			)
		)
		.returning({ id: events.id });
	return moved.length;
}

/** Für die Einstellungen: Termine eines Kalenders lokal verwerfen, wenn der Abgleich abgeschaltet wird. */
export async function dropCalendarEvents(calendarId: string, familyId?: string) {
	if (familyId) await archiveOldEvents(familyId, [calendarId]);
	await db
		.delete(events)
		.where(
			and(eq(events.calendarId, calendarId), isNull(events.deletedAt), eq(events.dirty, false))
		);
}
