/**
 * Gesundheit der Tablets: Akku, Selbsttest, Stille. Das Tablet meldet seinen Zustand, der
 * Server vergleicht mit dem letzten und warnt die Eltern (GF-19, JA-22, JJ-21).
 * Eine Akkutemperatur liefert der Browser nicht – Hitze zeigt sich nur indirekt.
 */

export const DEVICE_CHECKS = ['secure', 'camera', 'microphone', 'speech', 'wakeLock'] as const;
export type DeviceCheck = (typeof DEVICE_CHECKS)[number];

export const CHECK_LABELS: Record<DeviceCheck, string> = {
	secure: 'Sichere Verbindung (https)',
	camera: 'Kamera erlaubt',
	microphone: 'Mikrofon erlaubt',
	speech: 'Sprachausgabe',
	wakeLock: 'Bildschirm bleibt an'
};

export type DeviceStatus = {
	battery: { level: number; charging: boolean } | null;
	/** Ergebnis des Selbsttests; fehlende Einträge: nicht geprüft */
	checks: Partial<Record<DeviceCheck, boolean>>;
	/** Läuft in Fully Kiosk */
	fully: boolean;
	/** Browser-Kennung, gekürzt – ändert sich nach einem Update von Fully/Android */
	agent: string;
};

/** Liest den Zustand aus unbekannten Daten (vom Tablet). */
export function parseStatus(raw: unknown): DeviceStatus | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	let battery: DeviceStatus['battery'] = null;
	const b = r.battery as Record<string, unknown> | null | undefined;
	if (b && typeof b === 'object' && typeof b.level === 'number' && Number.isFinite(b.level)) {
		battery = {
			level: Math.max(0, Math.min(100, Math.round(b.level))),
			charging: b.charging === true
		};
	}
	const checks: DeviceStatus['checks'] = {};
	const c = r.checks as Record<string, unknown> | null | undefined;
	if (c && typeof c === 'object') {
		for (const key of DEVICE_CHECKS) if (typeof c[key] === 'boolean') checks[key] = c[key];
	}
	return {
		battery,
		checks,
		fully: r.fully === true,
		agent: typeof r.agent === 'string' ? r.agent.slice(0, 200) : ''
	};
}

/** Akku unter dieser Grenze und nicht am Strom → Mitteilung */
export const BATTERY_LOW = 20;
/** So lange still (tagsüber) → Mitteilung */
export const SILENT_MINUTES = 20;

export type DeviceWarning = {
	key: string;
	level: 'warn' | 'bad';
	text: string;
	/** Als Mitteilung an die Eltern (sonst nur in den Einstellungen) */
	push: boolean;
};

/**
 * Was stimmt nicht? `prev`: der zuvor gemeldete Zustand (für „ging vorher, jetzt nicht“),
 * `hour`: Ortszeit (Stille zählt nur tagsüber, 7–21 Uhr).
 */
export function deviceWarnings(
	name: string,
	status: DeviceStatus | null,
	prev: DeviceStatus | null,
	lastSeenAt: Date | null,
	now: Date,
	hour: number
): DeviceWarning[] {
	const out: DeviceWarning[] = [];
	const day = now.toISOString().slice(0, 10);
	if (
		lastSeenAt &&
		hour >= 7 &&
		hour < 21 &&
		now.getTime() - lastSeenAt.getTime() > SILENT_MINUTES * 60_000
	) {
		out.push({
			key: `silent:${lastSeenAt.toISOString()}`,
			level: 'bad',
			text: `Tablet „${name}“ meldet sich seit ${Math.round((now.getTime() - lastSeenAt.getTime()) / 60_000)} Minuten nicht. Strom, WLAN oder Fully prüfen.`,
			push: true
		});
	}
	if (!status) return out;
	const b = status.battery;
	if (b && b.level < BATTERY_LOW && !b.charging) {
		out.push({
			key: `battery-low:${day}`,
			level: 'bad',
			text: `Tablet „${name}“: Akku bei ${b.level} % und nicht am Strom.`,
			push: true
		});
	}
	if (b && b.level >= 100 && b.charging) {
		out.push({
			key: 'battery-full',
			level: 'warn',
			text: `Tablet „${name}“ hängt dauerhaft bei 100 % am Strom. Das lässt den Akku altern und aufblähen – am Tablet „Akku schützen“ (Ladung bis 85 %) einschalten.`,
			push: false
		});
	}
	for (const key of DEVICE_CHECKS) {
		if (status.checks[key] !== false) continue;
		const before = prev?.checks[key] === true;
		const updated = !!prev && prev.agent !== status.agent;
		out.push({
			key: `check:${key}:${status.agent}`,
			level: before ? 'bad' : 'warn',
			text: before
				? `Tablet „${name}“: ${CHECK_LABELS[key]} geht nicht mehr${updated ? ' – seit einem Update von Fully oder Android' : ''}.`
				: `Tablet „${name}“: ${CHECK_LABELS[key]} fehlt.`,
			push: before
		});
	}
	return out;
}
