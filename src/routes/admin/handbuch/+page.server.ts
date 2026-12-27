import { isNull, sql } from 'drizzle-orm';
import type { PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import {
	devices,
	families,
	googleAccounts,
	members,
	picnicAccounts,
	untisAccounts
} from '#lib/server/db/schema.js';
import { requireServerAdmin } from '#lib/server/auth.js';
import { opsState, serverAdmins } from '#lib/server/ops.js';
import { currentVersion, lastUpdate, listBackups, newestDailyBackup } from '#lib/server/update.js';
import { googleOverview } from '#lib/server/google/admin.js';
import { isSubscription, subscriptionInfo } from '#lib/ai-access.js';
import { callbackUrl } from '../../app/calendar/google/oauth-cookie.js';

/** Notfall-Handbuch: alles, was jemand braucht, wenn der/die Admin ausfällt – aus dem Ist-Stand */
export const load: PageServerLoad = async (event) => {
	requireServerAdmin(event);
	const count = (table: typeof googleAccounts | typeof picnicAccounts | typeof untisAccounts) =>
		sql<number>`(select count(*)::int from ${table} where ${table.familyId} = ${families.id})`;
	const list = await db
		.select({
			id: families.id,
			name: families.name,
			aiProvider: families.aiProvider,
			hasAiKey: sql<boolean>`${families.voiceAiKey} is not null`,
			hasDhl: sql<boolean>`${families.dhlApiKey} is not null`,
			google: count(googleAccounts),
			picnic: count(picnicAccounts),
			untis: count(untisAccounts)
		})
		.from(families)
		.where(isNull(families.disabledAt))
		.orderBy(families.name);
	const people = await db
		.select({ familyId: members.familyId, name: members.displayName, role: members.role })
		.from(members);
	const tablets = await db
		.select({ familyId: devices.familyId, name: devices.name, lastSeenAt: devices.lastSeenAt })
		.from(devices)
		.where(isNull(devices.revokedAt));
	const daily = await newestDailyBackup();
	const google = await googleOverview(callbackUrl(event.url));
	return {
		origin: event.url.origin,
		version: currentVersion(),
		admins: await serverAdmins(),
		ops: (await opsState()).map(({ title, detail, level }) => ({ title, detail, level })),
		update: await lastUpdate(),
		backups: (await listBackups()).map((b) => ({ name: b.name, at: b.at.toISOString() })),
		daily: daily && daily !== 'none' ? daily.at.toISOString() : daily,
		googleReady: google.configured,
		families: list.map((f) => ({
			id: f.id,
			name: f.name,
			parents: people.filter((p) => p.familyId === f.id && p.role === 'parent').map((p) => p.name),
			children: people.filter((p) => p.familyId === f.id && p.role === 'child').map((p) => p.name),
			tablets: tablets
				.filter((t) => t.familyId === f.id)
				.map((t) => ({ name: t.name, lastSeenAt: t.lastSeenAt?.toISOString() ?? null })),
			services: [
				f.google ? `Google Kalender (${f.google} Konto${f.google === 1 ? '' : 'en'})` : null,
				isSubscription(f.aiProvider)
					? `KI über ${subscriptionInfo(f.aiProvider).label}`
					: f.hasAiKey
						? 'KI über Anthropic-Schlüssel'
						: null,
				f.picnic ? 'Picnic' : null,
				f.untis ? 'WebUntis' : null,
				f.hasDhl ? 'DHL-Sendungsverfolgung' : null
			].filter((s): s is string => !!s)
		}))
	};
};
