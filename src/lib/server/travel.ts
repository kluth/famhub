/** Was von „Schule & Unterwegs“ ist eingerichtet? (für Navigation und Startseite) */
import { eq, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { parcels, transitStops, untisLinks } from './db/schema.js';

export async function travelFlags(familyId: string) {
	const [row] = await db
		.select({
			school: sql<number>`(select count(*)::int from ${untisLinks} where ${eq(untisLinks.familyId, familyId)})`,
			stops: sql<number>`(select count(*)::int from ${transitStops} where ${eq(transitStops.familyId, familyId)})`,
			parcels: sql<number>`(select count(*)::int from ${parcels} where ${eq(parcels.familyId, familyId)})`
		})
		.from(sql`(select 1) as one`);
	return {
		school: (row?.school ?? 0) > 0,
		unterwegs: (row?.stops ?? 0) > 0 || (row?.parcels ?? 0) > 0
	};
}
