import { and, eq } from 'drizzle-orm';
import { db } from './db/index.js';
import { calendars, googleAccounts } from './db/schema.js';
import { publish } from './events.js';
import { ensureLocalCalendar } from './calendar.js';
import {
	archiveOldEvents,
	dropCalendarEvents,
	importCalendars,
	syncAccount
} from './calendar-sync.js';
import { decryptToken, encryptToken } from './google/crypto.js';
import { GoogleAuthError, revokeToken } from './google/oauth.js';
import { FormError } from './validation.js';

const UUID = /^[0-9a-f-]{36}$/i;

export async function listAccounts(familyId: string) {
	return db
		.select({
			id: googleAccounts.id,
			email: googleAccounts.email,
			memberId: googleAccounts.memberId,
			lastSyncAt: googleAccounts.lastSyncAt,
			lastError: googleAccounts.lastError
		})
		.from(googleAccounts)
		.where(eq(googleAccounts.familyId, familyId))
		.orderBy(googleAccounts.createdAt);
}

/** Nach erfolgreicher Anmeldung: Konto anlegen bzw. Token erneuern, Kalender holen. */
export async function saveAccount(opts: {
	familyId: string;
	memberId: string;
	email: string;
	refreshToken: string;
	accessToken: string;
	expiresIn: number;
}) {
	const values = {
		refreshToken: await encryptToken(opts.refreshToken),
		accessToken: opts.accessToken,
		accessTokenExpiresAt: new Date(Date.now() + opts.expiresIn * 1000),
		lastError: null
	};
	const [account] = await db
		.insert(googleAccounts)
		.values({ familyId: opts.familyId, memberId: opts.memberId, email: opts.email, ...values })
		.onConflictDoUpdate({
			target: [googleAccounts.familyId, googleAccounts.email],
			set: values
		})
		.returning();
	await importCalendars(account.id);
	// Erster Abgleich im Hintergrund
	syncAccount(account.id).catch((e: unknown) => console.error('Erster Kalender-Abgleich', e));
	return account;
}

export async function syncNow(familyId: string, accountId: string) {
	if (!UUID.test(accountId)) throw new FormError('Konto nicht gefunden.');
	const [account] = await db
		.select({ id: googleAccounts.id })
		.from(googleAccounts)
		.where(and(eq(googleAccounts.id, accountId), eq(googleAccounts.familyId, familyId)));
	if (!account) throw new FormError('Konto nicht gefunden.');
	try {
		await importCalendars(account.id);
	} catch (e) {
		const message =
			e instanceof GoogleAuthError ? e.message : 'Google ist gerade nicht erreichbar.';
		await db
			.update(googleAccounts)
			.set({ lastError: message })
			.where(eq(googleAccounts.id, account.id));
		publish(familyId, 'calendar');
		throw new FormError(message);
	}
	await syncAccount(account.id);
}

export async function disconnectAccount(familyId: string, accountId: string) {
	if (!UUID.test(accountId)) throw new FormError('Konto nicht gefunden.');
	// Alte Termine retten, bevor die Kalender des Kontos (samt Terminen) verschwinden
	const owned = await db
		.select({ id: calendars.id })
		.from(calendars)
		.where(and(eq(calendars.accountId, accountId), eq(calendars.familyId, familyId)));
	await archiveOldEvents(
		familyId,
		owned.map((c) => c.id)
	);
	const [account] = await db
		.delete(googleAccounts)
		.where(and(eq(googleAccounts.id, accountId), eq(googleAccounts.familyId, familyId)))
		.returning();
	if (!account) throw new FormError('Konto nicht gefunden.');
	try {
		await revokeToken(await decryptToken(account.refreshToken));
	} catch {
		// Widerrufen ist nett, aber nicht nötig: das Token ist lokal gelöscht
	}
	await ensureDefault(familyId);
	publish(familyId, 'calendar');
}

/** Es gibt immer einen Standardkalender für neue Termine. */
async function ensureDefault(familyId: string) {
	const list = await db.select().from(calendars).where(eq(calendars.familyId, familyId));
	if (list.some((c) => c.isDefault && c.writable && c.syncEnabled)) return;
	const local = await ensureLocalCalendar(familyId);
	await db.update(calendars).set({ isDefault: false }).where(eq(calendars.familyId, familyId));
	await db.update(calendars).set({ isDefault: true }).where(eq(calendars.id, local.id));
}

export async function updateCalendarSettings(
	familyId: string,
	calendarId: string,
	input: { syncEnabled: boolean; memberId: string | null; isDefault: boolean; color: string | null }
) {
	if (!UUID.test(calendarId)) throw new FormError('Kalender nicht gefunden.');
	const [cal] = await db
		.select()
		.from(calendars)
		.where(and(eq(calendars.id, calendarId), eq(calendars.familyId, familyId)));
	if (!cal) throw new FormError('Kalender nicht gefunden.');
	const syncEnabled = cal.accountId ? input.syncEnabled : true;
	const isDefault = input.isDefault && syncEnabled && cal.writable;
	if (input.isDefault && !isDefault) {
		throw new FormError('Neue Termine können nur in einen beschreibbaren, aktiven Kalender.');
	}
	if (isDefault) {
		await db.update(calendars).set({ isDefault: false }).where(eq(calendars.familyId, familyId));
	}
	await db
		.update(calendars)
		.set({
			syncEnabled,
			memberId: input.memberId,
			isDefault,
			...(input.color ? { color: input.color } : {})
		})
		.where(eq(calendars.id, cal.id));
	if (cal.syncEnabled && !syncEnabled) await dropCalendarEvents(cal.id, familyId);
	await ensureDefault(familyId);
	publish(familyId, 'calendar');
	if (!cal.syncEnabled && syncEnabled && cal.accountId) {
		syncAccount(cal.accountId).catch((e: unknown) => console.error('Kalender-Abgleich', e));
	}
}
