/**
 * Holt Text von einer Adresse, die Nutzer eingegeben haben (z. B. Abfuhrkalender).
 * Schutz gegen Missbrauch als Proxy ins Heimnetz (SSRF): nur https, keine privaten,
 * lokalen oder reservierten Adressen – auch nicht nach Weiterleitungen –, Größen- und Zeitlimit.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { ALLOW_PRIVATE_FETCH } from '$app/env/private';
import { FormError } from './validation.js';

const MAX_REDIRECTS = 3;

function ipv4Blocked(ip: string): boolean {
	const [a, b] = ip.split('.').map(Number);
	return (
		a === 0 ||
		a === 10 ||
		a === 127 ||
		(a === 100 && b >= 64 && b <= 127) ||
		(a === 169 && b === 254) ||
		(a === 172 && b >= 16 && b <= 31) ||
		(a === 192 && b === 168) ||
		(a === 192 && b === 0) ||
		(a === 198 && (b === 18 || b === 19)) ||
		a >= 224
	);
}

/** Private, lokale und reservierte Adressen (IPv4 und IPv6). */
export function isBlockedAddress(ip: string): boolean {
	const kind = isIP(ip);
	if (kind === 4) return ipv4Blocked(ip);
	if (kind !== 6) return true;
	const lower = ip.toLowerCase();
	const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
	if (mapped) return ipv4Blocked(mapped[1]);
	return (
		lower === '::' ||
		lower === '::1' ||
		/^f[cd]/.test(lower) ||
		/^fe[89ab]/.test(lower) ||
		lower.startsWith('ff') ||
		lower.startsWith('64:ff9b:') ||
		lower.startsWith('2001:db8')
	);
}

/** Prüft eine eingegebene Kalender-Adresse; `webcal://` wird zu `https://`. */
export function normalizeFeedUrl(input: string): URL {
	let url: URL;
	try {
		url = new URL(input.trim().replace(/^webcals?:\/\//i, 'https://'));
	} catch {
		throw new FormError('Das ist keine gültige Adresse.', 'url');
	}
	if (url.username || url.password) {
		throw new FormError('Adressen mit Zugangsdaten werden nicht unterstützt.', 'url');
	}
	if (url.protocol !== 'https:' && !(ALLOW_PRIVATE_FETCH && url.protocol === 'http:')) {
		throw new FormError('Bitte eine https-Adresse angeben.', 'url');
	}
	return url;
}

async function assertPublicHost(url: URL) {
	if (ALLOW_PRIVATE_FETCH) return;
	const host = url.hostname.replace(/^\[|\]$/g, '');
	const addresses = isIP(host)
		? [{ address: host }]
		: await lookup(host, { all: true }).catch(() => {
				throw new FormError(`Der Server „${host}“ ist nicht erreichbar.`);
			});
	if (addresses.length === 0 || addresses.some((a) => isBlockedAddress(a.address))) {
		throw new FormError('Diese Adresse zeigt ins lokale Netz und ist nicht erlaubt.');
	}
}

export async function fetchPublicText(
	input: string,
	opts: { maxBytes?: number; timeoutMs?: number; accept?: string } = {}
): Promise<string> {
	const maxBytes = opts.maxBytes ?? 2 * 1024 * 1024;
	let url = normalizeFeedUrl(input);
	const signal = AbortSignal.timeout(opts.timeoutMs ?? 15_000);
	for (let hop = 0; ; hop++) {
		await assertPublicHost(url);
		let res: Response;
		try {
			res = await fetch(url, {
				redirect: 'manual',
				signal,
				headers: { accept: opts.accept ?? '*/*', 'user-agent': 'FamHub' }
			});
		} catch {
			throw new FormError('Der Kalender konnte nicht geladen werden (keine Antwort).');
		}
		if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
			if (hop >= MAX_REDIRECTS) throw new FormError('Zu viele Weiterleitungen.');
			url = normalizeFeedUrl(new URL(res.headers.get('location')!, url).href);
			continue;
		}
		if (!res.ok) throw new FormError(`Der Kalender konnte nicht geladen werden (${res.status}).`);
		if (Number(res.headers.get('content-length') ?? 0) > maxBytes) {
			throw new FormError('Der Kalender ist zu groß.');
		}
		const reader = res.body?.getReader();
		if (!reader) return '';
		const chunks: Uint8Array[] = [];
		let size = 0;
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > maxBytes) {
				await reader.cancel();
				throw new FormError('Der Kalender ist zu groß.');
			}
			chunks.push(value);
		}
		return new TextDecoder().decode(Buffer.concat(chunks));
	}
}
