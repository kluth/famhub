/**
 * Zustand der Tablets speichern und die Eltern warnen: Akku leer, Selbsttest gescheitert
 * (z. B. nach einem Fully-Update), Tablet still. Jede Warnung höchstens einmal (noticeLog).
 */
import { and, eq, isNull } from 'drizzle-orm';
import { db } from './db/index.js';
import { devices, families, noticeLog, type Device } from './db/schema.js';
import { notify } from './notify.js';
import { deviceWarnings, type DeviceStatus, type DeviceWarning } from '#lib/device-health.js';
import { hourIn } from '#lib/time.js';

/** Gemeldeter Zustand gilt so lange (danach zählt er nicht mehr für den Akku) */
const STATUS_FRESH_MS = 30 * 60_000;

async function warnOnce(familyId: string, deviceId: string, w: DeviceWarning) {
	if (!w.push) return;
	const [fresh] = await db
		.insert(noticeLog)
		.values({ familyId, key: `device:${deviceId}:${w.key}` })
		.onConflictDoNothing()
		.returning();
	if (!fresh) return;
	notify(
		{ familyId, onlyParents: true },
		{
			kind: 'family',
			title: 'Tablet braucht Hilfe',
			body: w.text,
			url: '/app/devices',
			tag: `device-${deviceId}`
		}
	);
}

/** Das Tablet meldet seinen Zustand */
export async function saveDeviceStatus(
	device: Device,
	timezone: string,
	status: DeviceStatus,
	now = new Date()
) {
	const prev = device.status ?? null;
	await db
		.update(devices)
		.set({ status, statusAt: now, lastSeenAt: now })
		.where(eq(devices.id, device.id));
	const warnings = deviceWarnings(device.name, status, prev, now, now, hourIn(now, timezone));
	for (const w of warnings) await warnOnce(device.familyId, device.id, w);
}

/** Alle 10 Minuten: stille Tablets und leere Akkus */
export async function checkDevices(now = new Date()) {
	const rows = await db
		.select({ device: devices, timezone: families.timezone })
		.from(devices)
		.innerJoin(families, eq(families.id, devices.familyId))
		.where(and(isNull(devices.revokedAt), isNull(families.disabledAt)));
	for (const { device, timezone } of rows) {
		const fresh =
			device.statusAt && now.getTime() - device.statusAt.getTime() < STATUS_FRESH_MS
				? (device.status ?? null)
				: null;
		// Ohne Vorher-Vergleich: hier zählen nur Stille und Akku, nicht der Selbsttest
		const warnings = deviceWarnings(
			device.name,
			fresh,
			fresh,
			device.lastSeenAt,
			now,
			hourIn(now, timezone)
		);
		for (const w of warnings) await warnOnce(device.familyId, device.id, w);
	}
}

/** Für die Einstellungen: Tablets mit Zustand und Hinweisen */
export async function deviceOverview(familyId: string, timezone: string, now = new Date()) {
	const rows = await db
		.select()
		.from(devices)
		.where(and(eq(devices.familyId, familyId), isNull(devices.revokedAt)))
		.orderBy(devices.name);
	return rows.map((d) => {
		const status = d.status ?? null;
		return {
			id: d.id,
			name: d.name,
			lastSeenAt: d.lastSeenAt?.toISOString() ?? null,
			statusAt: d.statusAt?.toISOString() ?? null,
			battery: status?.battery ?? null,
			checks: status?.checks ?? {},
			fully: status?.fully ?? false,
			warnings: deviceWarnings(d.name, status, null, d.lastSeenAt, now, hourIn(now, timezone)).map(
				(w) => ({ key: w.key, level: w.level, text: w.text })
			)
		};
	});
}
