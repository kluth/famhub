import { eq } from 'drizzle-orm';
import { db } from './db/index.js';
import {
	families,
	googleAccounts,
	noticeLog,
	picnicAccounts,
	untisAccounts,
	type Family
} from './db/schema.js';
import { notify } from './notify.js';
import { weatherHealth } from './weather.js';
import {
	connectionIssue,
	issueKey,
	worthTelling,
	type ConnectionIssue,
	type ConnectionState
} from '#lib/connections.js';

/** Alle Verbindungen einer Familie mit ihrem Zustand */
export async function familyConnections(
	family: Pick<
		Family,
		'id' | 'timezone' | 'latitude' | 'longitude' | 'wasteIcalUrl' | 'wasteSyncedAt' | 'wasteError'
	>
): Promise<ConnectionState[]> {
	const [google, picnic, untis] = await Promise.all([
		db.select().from(googleAccounts).where(eq(googleAccounts.familyId, family.id)),
		db.select().from(picnicAccounts).where(eq(picnicAccounts.familyId, family.id)),
		db.select().from(untisAccounts).where(eq(untisAccounts.familyId, family.id))
	]);
	const out: ConnectionState[] = [];
	for (const g of google) {
		out.push({
			key: 'google',
			id: g.id,
			label: `Google-Kalender (${g.email})`,
			okAt: g.lastSyncAt,
			error: g.lastError,
			href: '/app/calendar/settings',
			ownerId: g.memberId
		});
	}
	for (const p of picnic) {
		out.push({
			key: 'picnic',
			id: p.familyId,
			label: 'Picnic',
			okAt: null,
			error: p.pending2fa ? 'Picnic wartet noch auf den SMS-Code.' : p.lastError,
			href: '/app/shopping/picnic',
			ownerId: null
		});
	}
	for (const u of untis) {
		out.push({
			key: 'untis',
			id: u.id,
			label: `Stundenplan (${u.schoolName})`,
			okAt: u.syncedAt,
			error: u.lastError,
			href: '/app/school',
			ownerId: null
		});
	}
	if (family.wasteIcalUrl) {
		out.push({
			key: 'waste',
			id: family.id,
			label: 'Müllkalender',
			okAt: family.wasteSyncedAt,
			error: family.wasteError,
			href: '/app/waste',
			ownerId: null
		});
	}
	const weather = weatherHealth(family.latitude, family.longitude, family.timezone);
	if (weather) {
		out.push({
			key: 'weather',
			id: family.id,
			label: 'Wetter',
			okAt: weather.okAt,
			error: weather.error,
			href: '/app/settings',
			ownerId: null
		});
	}
	return out;
}

/** Gestörte Verbindungen, die schon lange genug gestört sind */
export async function connectionIssues(
	family: Parameters<typeof familyConnections>[0],
	now = new Date()
): Promise<ConnectionIssue[]> {
	return (await familyConnections(family))
		.map((c) => connectionIssue(c, now))
		.filter((i): i is ConnectionIssue => i !== null && worthTelling(i, now));
}

/**
 * Stündlich: je Störung einmal an den Besitzer (sonst an die Eltern), mit Link zum neu
 * Verbinden. Wetter meldet sich nur am Tablet – da kann niemand etwas tun.
 */
export async function checkConnections(now = new Date()) {
	const all = await db.select().from(families);
	for (const family of all) {
		const issues = (await connectionIssues(family, now)).filter((i) => i.key !== 'weather');
		for (const issue of issues) {
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: issueKey(issue) })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			notify(
				issue.ownerId
					? { familyId: family.id, memberIds: [issue.ownerId] }
					: { familyId: family.id, onlyParents: true },
				{
					kind: 'orga',
					title: `${issue.label}: bitte neu verbinden`,
					body: issue.problem,
					url: issue.href,
					tag: `conn-${issue.key}-${issue.id}`
				}
			);
		}
	}
}
