/** Reine Hilfsfunktionen rund um Push-Abos (ohne Datenbank, gut testbar). */

/** Push-Dienste der gängigen Browser (Chrome/Android, Firefox, Safari/iOS, Edge). */
const PUSH_HOSTS = ['fcm.googleapis.com', 'android.googleapis.com'];
const PUSH_HOST_SUFFIXES = ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];

export function isAllowedEndpoint(endpoint: string, allowAny: boolean): boolean {
	let url: URL;
	try {
		url = new URL(endpoint);
	} catch {
		return false;
	}
	if (allowAny) return url.protocol === 'https:' || url.protocol === 'http:';
	if (url.protocol !== 'https:' || url.port) return false;
	const host = url.hostname;
	return (
		PUSH_HOSTS.includes(host) ||
		host === 'updates.push.services.mozilla.com' ||
		PUSH_HOST_SUFFIXES.some((s) => host.endsWith(s))
	);
}

/** Kurzer, menschenlesbarer Gerätename aus dem User-Agent. */
export function deviceLabel(userAgent: string | null): string {
	const ua = userAgent ?? '';
	const os = /iPhone|iPad/.test(ua)
		? 'iPhone/iPad'
		: /Android/.test(ua)
			? 'Android'
			: /Windows/.test(ua)
				? 'Windows'
				: /Mac OS X/.test(ua)
					? 'Mac'
					: /Linux/.test(ua)
						? 'Linux'
						: 'Gerät';
	const browser = /Edg\//.test(ua)
		? 'Edge'
		: /Firefox\//.test(ua)
			? 'Firefox'
			: /Chrome\//.test(ua)
				? 'Chrome'
				: /Safari\//.test(ua)
					? 'Safari'
					: 'Browser';
	return `${os} · ${browser}`;
}

export type SubscriptionInput = { endpoint: string; keys: { p256dh: string; auth: string } };

export function parseSubscription(value: unknown, allowAny: boolean): SubscriptionInput | null {
	if (!value || typeof value !== 'object') return null;
	const v = value as Record<string, unknown>;
	const keys = v.keys as Record<string, unknown> | undefined;
	if (typeof v.endpoint !== 'string' || v.endpoint.length > 2000) return null;
	if (!keys || typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') return null;
	if (!/^[A-Za-z0-9_-]{80,100}$/.test(keys.p256dh) || !/^[A-Za-z0-9_-]{16,40}$/.test(keys.auth)) {
		return null;
	}
	if (!isAllowedEndpoint(v.endpoint, allowAny)) return null;
	return { endpoint: v.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}
