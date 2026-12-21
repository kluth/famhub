/**
 * Holt Text von einer Adresse, die Nutzer eingegeben haben (z. B. Abfuhrkalender).
 * Schutz gegen Missbrauch als Proxy ins Heimnetz (SSRF): nur https, keine privaten,
 * lokalen oder reservierten Adressen – auch nicht nach Weiterleitungen und auch nicht,
 * wenn ein DNS-Server beim Verbindungsaufbau plötzlich eine andere Adresse liefert
 * (DNS-Rebinding: geprüft wird genau die Adresse, zu der verbunden wird) –, Größen- und Zeitlimit.
 */
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { ALLOW_PRIVATE_FETCH } from '$app/env/private';
import { FormError } from './validation.js';

const MAX_REDIRECTS = 3;

const blocked = new BlockList();
for (const [net, prefix] of [
	['0.0.0.0', 8], // „dieses Netz“
	['10.0.0.0', 8],
	['100.64.0.0', 10], // Carrier-Grade NAT
	['127.0.0.0', 8],
	['169.254.0.0', 16], // Link-local, Cloud-Metadaten
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.0.2.0', 24],
	['192.168.0.0', 16],
	['198.18.0.0', 15],
	['198.51.100.0', 24],
	['203.0.113.0', 24],
	['224.0.0.0', 4], // Multicast
	['240.0.0.0', 4] // reserviert, inkl. Broadcast
] as const) {
	blocked.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
	['::', 96], // ::, ::1 und veraltete IPv4-kompatible Adressen (::a.b.c.d)
	['64:ff9b::', 96], // NAT64
	['64:ff9b:1::', 48],
	['100::', 64], // Discard
	['2001::', 32], // Teredo
	['2001:db8::', 32], // Dokumentation
	['2002::', 16], // 6to4 (bettet IPv4-Adressen ein)
	['fc00::', 7], // Unique local
	['fe80::', 10], // Link-local
	['fec0::', 10], // Site-local (veraltet)
	['ff00::', 8] // Multicast
] as const) {
	blocked.addSubnet(net, prefix, 'ipv6');
}

/** Private, lokale und reservierte Adressen (IPv4, IPv6 und IPv4 in IPv6). */
export function isBlockedAddress(ip: string): boolean {
	const kind = isIP(ip);
	if (kind === 0) return true;
	// BlockList prüft bei ::ffff:… (auch hexadezimal) die eingebettete IPv4-Adresse
	return blocked.check(ip, kind === 4 ? 'ipv4' : 'ipv6');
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

const LOCAL_NETWORK = 'Diese Adresse zeigt ins lokale Netz und ist nicht erlaubt.';

class BlockedHostError extends Error {}

type LookupCallback = (
	err: NodeJS.ErrnoException | null,
	address: string | LookupAddress[],
	family?: number
) => void;

/**
 * DNS-Auflösung für den Verbindungsaufbau: Liefert der Name auch nur eine gesperrte
 * Adresse, wird gar nicht verbunden.
 */
export function guardedLookup(
	hostname: string,
	options: { all?: boolean; family?: number | string },
	callback: LookupCallback
) {
	dnsLookup(hostname, { ...options, all: true } as { all: true }, (err, addresses) => {
		if (err) return callback(err, []);
		if (addresses.length === 0 || addresses.some((a) => isBlockedAddress(a.address))) {
			return callback(new BlockedHostError(LOCAL_NETWORK), []);
		}
		if (options.all) return callback(null, addresses);
		callback(null, addresses[0].address, addresses[0].family);
	});
}

function get(url: URL, opts: { accept: string; signal: AbortSignal }): Promise<IncomingMessage> {
	const host = url.hostname.replace(/^\[|\]$/g, '');
	if (!ALLOW_PRIVATE_FETCH && isIP(host) && isBlockedAddress(host)) {
		return Promise.reject(new BlockedHostError(LOCAL_NETWORK));
	}
	const request = url.protocol === 'http:' ? httpRequest : httpsRequest;
	return new Promise((resolve, reject) => {
		const req = request(
			url,
			{
				method: 'GET',
				signal: opts.signal,
				headers: { accept: opts.accept, 'user-agent': 'FamHub' },
				...(ALLOW_PRIVATE_FETCH ? {} : { lookup: guardedLookup })
			},
			resolve
		);
		req.on('error', reject);
		req.end();
	});
}

export async function fetchPublicText(
	input: string,
	opts: { maxBytes?: number; timeoutMs?: number; accept?: string; label?: string } = {}
): Promise<string> {
	const label = opts.label ?? 'Der Kalender';
	const maxBytes = opts.maxBytes ?? 2 * 1024 * 1024;
	let url = normalizeFeedUrl(input);
	const signal = AbortSignal.timeout(opts.timeoutMs ?? 15_000);
	for (let hop = 0; ; hop++) {
		let res: IncomingMessage;
		try {
			res = await get(url, { accept: opts.accept ?? '*/*', signal });
		} catch (e) {
			if (e instanceof BlockedHostError) throw new FormError(e.message);
			if ((e as NodeJS.ErrnoException).code === 'ENOTFOUND') {
				throw new FormError(`Der Server „${url.hostname}“ ist nicht erreichbar.`);
			}
			throw new FormError(`${label} konnte nicht geladen werden (keine Antwort).`);
		}
		const status = res.statusCode ?? 0;
		const location = res.headers.location;
		if (status >= 300 && status < 400 && location) {
			res.resume();
			if (hop >= MAX_REDIRECTS) throw new FormError('Zu viele Weiterleitungen.');
			url = normalizeFeedUrl(new URL(location, url).href);
			continue;
		}
		if (status < 200 || status >= 300) {
			res.resume();
			throw new FormError(`${label} konnte nicht geladen werden (${status}).`);
		}
		if (Number(res.headers['content-length'] ?? 0) > maxBytes) {
			res.destroy();
			throw new FormError(`${label} ist zu groß.`);
		}
		const chunks: Buffer[] = [];
		let size = 0;
		try {
			for await (const chunk of res) {
				const buf = chunk as Buffer;
				size += buf.byteLength;
				if (size > maxBytes) {
					res.destroy();
					throw new FormError(`${label} ist zu groß.`);
				}
				chunks.push(buf);
			}
		} catch (e) {
			if (e instanceof FormError) throw e;
			throw new FormError(`${label} konnte nicht geladen werden (keine Antwort).`);
		}
		return Buffer.concat(chunks).toString('utf8');
	}
}
