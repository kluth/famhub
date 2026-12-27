/**
 * Selbsttest am Tablet (im Browser): Akku, Kamera- und Mikrofon-Erlaubnis, Sprachausgabe,
 * „Bildschirm bleibt an“. Was sich nicht feststellen lässt, bleibt weg (statt „kaputt“).
 */
import type { DeviceStatus } from './device-health';

type FullyBattery = { getBatteryLevel?: () => number | string; isPlugged?: () => boolean };

async function permission(name: string): Promise<boolean | undefined> {
	try {
		const state = await navigator.permissions.query({ name: name as PermissionName });
		if (state.state === 'granted') return true;
		if (state.state === 'denied') return false;
	} catch {
		// Nicht abfragbar (ältere Browser)
	}
	return undefined;
}

async function battery(): Promise<DeviceStatus['battery']> {
	const nav = navigator as Navigator & {
		getBattery?: () => Promise<{ level: number; charging: boolean }>;
	};
	try {
		if (nav.getBattery) {
			const b = await nav.getBattery();
			return { level: Math.round(b.level * 100), charging: b.charging };
		}
	} catch {
		// weiter mit Fully
	}
	const f = (window as unknown as { fully?: FullyBattery }).fully;
	if (f?.getBatteryLevel) {
		const level = Number(f.getBatteryLevel());
		if (Number.isFinite(level)) return { level, charging: f.isPlugged?.() === true };
	}
	return null;
}

export async function selfTest(): Promise<DeviceStatus> {
	const checks: DeviceStatus['checks'] = { secure: window.isSecureContext };
	const [camera, microphone] = await Promise.all([permission('camera'), permission('microphone')]);
	if (camera !== undefined) checks.camera = camera;
	if (microphone !== undefined) checks.microphone = microphone;
	if ('speechSynthesis' in window) {
		if (speechSynthesis.getVoices().length > 0) checks.speech = true;
	} else {
		checks.speech = false;
	}
	checks.wakeLock = 'wakeLock' in navigator || !!(window as unknown as { fully?: unknown }).fully;
	return {
		battery: await battery(),
		checks,
		fully: !!(window as unknown as { fully?: unknown }).fully,
		agent: navigator.userAgent.slice(0, 200)
	};
}

/** Zustand an den Server melden */
export async function reportStatus(): Promise<void> {
	try {
		await fetch('/kiosk/status', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(await selfTest())
		});
	} catch {
		// Kein Server: beim nächsten Mal
	}
}
