/**
 * Lokale Ausweichadresse (P14): Fällt das Internet aus, wechselt das Tablet auf die Adresse
 * des FamHub-Servers im Heimnetz – und zurück, sobald die Hauptadresse wieder erreichbar ist.
 */

/** So lange keine Verbindung zum Server, bevor das Tablet ins Heimnetz wechselt */
export const GO_LOCAL_AFTER_MS = 90_000;
/** So oft fragt das Tablet im Heimnetz, ob die Hauptadresse wieder geht */
export const PRIMARY_CHECK_MS = 30_000;

function privateIpv4(host: string): boolean {
	const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
	if (!m) return false;
	const [a, b] = [Number(m[1]), Number(m[2])];
	if ([m[1], m[2], m[3], m[4]].some((p) => Number(p) > 255)) return false;
	return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

const LOCAL_SUFFIXES = ['.local', '.lan', '.home', '.home.arpa', '.internal', '.fritz.box'];

/** Nur Adressen im Heimnetz: private IPs, localhost, Namen ohne Punkt oder mit Heimnetz-Endung */
export function isLocalHost(hostname: string): boolean {
	const h = hostname.toLowerCase();
	if (privateIpv4(h) || h === 'localhost') return true;
	if (/^[a-z0-9-]+$/.test(h)) return true;
	return LOCAL_SUFFIXES.some((s) => h.endsWith(s) && h.length > s.length);
}

/** Eingabe prüfen; liefert den Ursprung („http://192.168.1.10:3000“) oder null */
export function parseLocalUrl(input: string): string | null {
	const text = input.trim();
	if (!text) return null;
	let url: URL;
	try {
		url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `http://${text}`);
	} catch {
		return null;
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
	if (url.username || url.password) return null;
	if ((url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) return null;
	if (!isLocalHost(url.hostname)) return null;
	return url.origin;
}

export function shouldGoLocal(s: {
	onLocal: boolean;
	hasTicket: boolean;
	/** Tablet selbst ohne WLAN: dann hilft das Heimnetz auch nicht */
	deviceOffline: boolean;
	offlineMs: number;
}): boolean {
	return !s.onLocal && s.hasTicket && !s.deviceOffline && s.offlineMs >= GO_LOCAL_AFTER_MS;
}
