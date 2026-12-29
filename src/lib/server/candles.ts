/** Kerzen-Wächter (DZ-08, ON-09) – Zustand je Familie, Prüfung jede Minute */
import { and, eq, isNotNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { devices, families } from './db/schema.js';
import { publish } from './events.js';
import { notify } from './notify.js';
import { candleNag, candleText } from '#lib/candles.js';
import { localDate, localTime } from '#lib/time.js';

const minutesOf = (hhmm: string) => {
	const [h, m] = hhmm.split(':').map(Number);
	return h * 60 + m;
};

export async function setCandles(familyId: string, on: boolean) {
	await db
		.update(families)
		.set(
			on
				? { candlesSince: new Date(), candlesNagAt: null }
				: { candlesSince: null, candlesNagAt: null }
		)
		.where(eq(families.id, familyId));
	publish(familyId, 'presence');
}

export async function candleTick(now = new Date()) {
	const list = await db
		.select({
			id: families.id,
			timezone: families.timezone,
			since: families.candlesSince,
			nagAt: families.candlesNagAt
		})
		.from(families)
		.where(isNotNull(families.candlesSince));
	for (const f of list) {
		if (!f.since) continue;
		const seen = await db
			.select({ presence: devices.presence })
			.from(devices)
			.where(and(eq(devices.familyId, f.id), isNotNull(devices.presence)));
		const lastSeen = Math.max(
			0,
			...seen
				.map((d) => d.presence)
				.filter((p) => p && (p.ids.length > 0 || p.strangers))
				.map((p) => Date.parse(p!.at))
				.filter((t) => Number.isFinite(t))
		);
		const today = localDate(now, f.timezone);
		const nag = candleNag({
			since: f.since.getTime(),
			lastSeen: lastSeen || null,
			lastNag: f.nagAt?.getTime() ?? null,
			now: now.getTime(),
			localMinutes: minutesOf(localTime(now, f.timezone)),
			lastNagLocalToday:
				f.nagAt && localDate(f.nagAt, f.timezone) === today
					? minutesOf(localTime(f.nagAt, f.timezone))
					: null
		});
		if (!nag) continue;
		await db
			.update(families)
			.set(nag === 'expired' ? { candlesSince: null, candlesNagAt: null } : { candlesNagAt: now })
			.where(eq(families.id, f.id));
		notify(
			{ familyId: f.id, onlyParents: true },
			{
				kind: 'family',
				title: '🕯️ Kerzen-Wächter',
				body: candleText(nag),
				url: '/app/durchsage',
				tag: 'candles',
				actions:
					nag === 'expired'
						? undefined
						: [
								{
									action: 'candles-off',
									title: 'Sind aus',
									post: '/app/durchsage?/candlesOff',
									fields: {}
								}
							]
			}
		);
		publish(f.id, 'presence');
	}
}
