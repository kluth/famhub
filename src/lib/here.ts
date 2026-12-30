/**
 * Eigene Position im Browser (Handy): nur auf Wunsch und nur im Gerät – sie geht nie an den
 * Server. Ist die Freigabe schon erteilt, fragt FamHub ohne Rückfrage nach.
 */
import type { LatLon } from './maps.js';

export type HereResult = { at: LatLon } | { error: string };

/** Hat der Browser die Freigabe schon erteilt? Dann gleich die Position holen. */
export async function hereAllowed(): Promise<boolean> {
	try {
		if (!('permissions' in navigator)) return false;
		const status = await navigator.permissions.query({ name: 'geolocation' });
		return status.state === 'granted';
	} catch {
		return false;
	}
}

export function locateHere(): Promise<HereResult> {
	return new Promise((resolve) => {
		if (!('geolocation' in navigator)) {
			resolve({ error: 'Dieses Gerät kann seinen Standort nicht bestimmen.' });
			return;
		}
		navigator.geolocation.getCurrentPosition(
			(pos) => resolve({ at: { lat: pos.coords.latitude, lon: pos.coords.longitude } }),
			(err) =>
				resolve({
					error:
						err.code === err.PERMISSION_DENIED
							? 'Standort nicht freigegeben – in den Browser-Einstellungen erlauben.'
							: 'Standort gerade nicht gefunden.'
				}),
			{ enableHighAccuracy: false, maximumAge: 5 * 60_000, timeout: 15_000 }
		);
	});
}
