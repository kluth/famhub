/**
 * Amtliche Wetterwarnungen des DWD über Bright Sky (api.brightsky.dev, frei, ohne Schlüssel):
 * Fokus-Karte am Tablet, eine Mitteilung je Warnung und bei Schnee oder Glätte die Aufgabe
 * „Gehweg räumen und streuen“ (Räumpflicht).
 */
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { BRIGHTSKY_API_URL } from '$app/env/private';
import { db } from './db/index.js';
import { chores, families, noticeLog, type Family } from './db/schema.js';
import { notify } from './notify.js';
import { publish } from './events.js';
import { todayFor } from './today.js';
import {
	alertNotice,
	needsClearing,
	notable,
	parseAlerts,
	relevantAlerts,
	type WeatherAlert
} from '#lib/warnings.js';

/** Bright Sky aktualisiert alle paar Minuten; zehn Minuten Zwischenspeicher reichen */
const CACHE_MS = 10 * 60_000;
const BACKOFF_MS = 5 * 60_000;
const cache = new Map<string, { at: number; alerts: WeatherAlert[] | null }>();

/** Warnungen für einen Ort (null: nicht erreichbar) */
export async function alertsAt(lat: number, lon: number, now = Date.now()) {
	const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
	const hit = cache.get(key);
	if (hit && now - hit.at < (hit.alerts ? CACHE_MS : BACKOFF_MS)) return hit.alerts;
	const url = new URL(`${BRIGHTSKY_API_URL}/alerts`);
	url.searchParams.set('lat', String(lat));
	url.searchParams.set('lon', String(lon));
	try {
		const res = await fetch(url, {
			signal: AbortSignal.timeout(8000),
			headers: { accept: 'application/json' }
		});
		if (!res.ok) throw new Error(`Bright Sky antwortet mit ${res.status}`);
		const alerts = parseAlerts(await res.json());
		cache.set(key, { at: now, alerts });
		return alerts;
	} catch (e) {
		console.warn('Wetterwarnungen nicht geladen:', e instanceof Error ? e.message : e);
		cache.set(key, { at: now, alerts: hit?.alerts ?? null });
		return hit?.alerts ?? null;
	}
}

/** Nur für Tests */
export function clearAlertCache() {
	cache.clear();
}

/** Was gilt jetzt oder bald für die Familie? Leer ohne Standort oder wenn abgeschaltet. */
export async function familyAlerts(
	family: Pick<Family, 'latitude' | 'longitude' | 'weatherWarnings'>,
	now = new Date()
): Promise<WeatherAlert[]> {
	if (!family.weatherWarnings || family.latitude === null || family.longitude === null) return [];
	const alerts = await alertsAt(family.latitude, family.longitude, now.getTime());
	return alerts ? relevantAlerts(alerts, now) : [];
}

/**
 * Hintergrund: je Warnung ab Stufe 2 eine Mitteilung an die Erwachsenen (Unterwegs), und bei
 * Räumpflicht einmal am Tag die Aufgabe „Gehweg räumen und streuen“.
 */
export async function sendWarningNotices(now = new Date()) {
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
		const alerts = await familyAlerts(family, now);
		for (const alert of alerts.filter(notable)) {
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `alert:${alert.id}`.slice(0, 200) })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			sent++;
			notify(
				{ familyId: family.id, onlyParents: true },
				{
					kind: 'travel',
					...alertNotice(alert, now, family.timezone),
					url: '/app',
					tag: `alert-${alert.id}`.slice(0, 60)
				}
			);
		}
		if (family.clearingDuty && needsClearing(alerts)) {
			const today = todayFor(family, now);
			const [fresh] = await db
				.insert(noticeLog)
				.values({ familyId: family.id, key: `clearing:${today}` })
				.onConflictDoNothing()
				.returning();
			if (!fresh) continue;
			await db.insert(chores).values({
				familyId: family.id,
				title: 'Gehweg räumen und streuen',
				icon: '❄️',
				points: 5,
				recurrence: 'once',
				assignment: 'anyone',
				assigneeIds: []
			});
			publish(family.id, 'chores');
		}
	}
	return sent;
}

export async function saveWarningSettings(familyId: string, form: FormData) {
	await db
		.update(families)
		.set({
			weatherWarnings: form.get('warnings') === 'on',
			clearingDuty: form.get('clearing') === 'on'
		})
		.where(eq(families.id, familyId));
	publish(familyId, 'family');
}
