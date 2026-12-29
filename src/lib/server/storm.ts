/**
 * Kurzfrist-Unwetter (JJ-17): kommt laut Stundenvorhersage in den nächsten drei Stunden
 * Gewitter, Sturm oder Starkregen, bekommen die Eltern einmal eine Mitteilung mit Checkliste.
 */
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { families, noticeLog, type Family } from './db/schema.js';
import { getWeather } from './weather.js';
import { notify } from './notify.js';
import { STORM_CHECKLIST, STORM_LABEL, inWords, stormSoon } from '#lib/hourly.js';
import { localDate, localTime } from '#lib/time.js';

export const STORM_PUSH_HOURS = 3;

export function localNow(family: Pick<Family, 'timezone'>, now = new Date()) {
	return `${localDate(now, family.timezone)}T${localTime(now, family.timezone)}`;
}

/** Für Tablet, Haussitter und Sprache: das nächste Unwetter in den kommenden Stunden */
export async function stormFor(
	family: Pick<Family, 'latitude' | 'longitude' | 'timezone'>,
	now = new Date()
) {
	const weather = await getWeather(family.latitude, family.longitude, family.timezone);
	return weather?.hours.length ? stormSoon(weather.hours, localNow(family, now)) : null;
}

export async function sendStormNotices(now = new Date()) {
	const list = await db
		.select()
		.from(families)
		.where(
			and(
				isNull(families.disabledAt),
				eq(families.weatherWarnings, true),
				isNotNull(families.latitude),
				isNotNull(families.longitude)
			)
		);
	let sent = 0;
	for (const family of list) {
		const weather = await getWeather(family.latitude, family.longitude, family.timezone);
		if (!weather?.hours.length) continue;
		const storm = stormSoon(weather.hours, localNow(family, now), STORM_PUSH_HOURS);
		if (!storm) continue;
		const [fresh] = await db
			.insert(noticeLog)
			.values({ familyId: family.id, key: `storm:${storm.hour.time}:${storm.kind}` })
			.onConflictDoNothing()
			.returning();
		if (!fresh) continue;
		sent++;
		notify(
			{ familyId: family.id, onlyParents: true },
			{
				kind: 'travel',
				title: `${STORM_LABEL[storm.kind]} ${inWords(storm.minutes)}`,
				body: `Gegen ${Number(storm.hour.time.slice(11, 13))} Uhr. Jetzt noch: ${STORM_CHECKLIST[storm.kind].join(', ')}.`,
				url: '/app',
				tag: `storm-${storm.hour.time}`
			}
		);
	}
	return sent;
}
