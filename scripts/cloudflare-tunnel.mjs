// Legt für FamHub einen Cloudflare Tunnel an – über die Cloudflare-API, ohne Klicks im Dashboard.
// Läuft im FamHub-Image (Node ist dort ohnehin vorhanden), aufgerufen von install.sh:
//
//   docker run --rm --env-file <datei> ghcr.io/kluth/famhub node /app/deploy/cloudflare-tunnel.mjs famhub.example.de
//
// Umgebung:
//   CLOUDFLARE_API_TOKEN    API-Token mit „Konto → Cloudflare Tunnel → Bearbeiten“ und
//                           „Zone → DNS → Bearbeiten“ (für die Domain)
//   CLOUDFLARE_REPLACE_DNS  =1: einen vorhandenen DNS-Eintrag für die Adresse überschreiben
//   CLOUDFLARE_API_URL      nur für Tests
//
// Ausgabe: das Tunnel-Token auf stdout, Fortschritt und Fehler auf stderr.
// Exit-Codes: 0 ok, 1 Fehler, 2 falscher Aufruf, 3 DNS-Eintrag existiert schon (CLOUDFLARE_REPLACE_DNS=1 überschreibt)
//
// Erneut ausführen ist unbedenklich: ein vorhandener Tunnel gleichen Namens wird weiterverwendet.

import { pathToFileURL } from 'node:url';

export const DEFAULT_API = 'https://api.cloudflare.com/client/v4';
/** Dienst im Docker-Netz, an den der Tunnel weiterleitet */
export const SERVICE = 'http://app:3000';

export class CloudflareError extends Error {
	/**
	 * @param {string} message
	 * @param {'fail' | 'dns-exists'} [kind]
	 */
	constructor(message, kind = 'fail') {
		super(message);
		this.kind = kind;
	}
}

/**
 * @typedef {{ code?: number, message?: string }} CfMessage
 * @typedef {{ success?: boolean, errors?: CfMessage[], result?: unknown }} CfResponse
 * @typedef {(method: string, path: string, body?: unknown) => Promise<unknown>} Api
 * @typedef {{ id: string, name: string, account: { id: string } }} Zone
 * @typedef {{ id: string, name: string }} Tunnel
 * @typedef {{ id: string, type: string, name: string, content: string, proxied?: boolean }} DnsRecord
 */

/** Gültiger Hostname (mindestens eine Subdomain-Ebene, keine IP) */
export function isHostname(/** @type {string} */ host) {
	return (
		host.length <= 253 &&
		/^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/.test(host) &&
		!/^[\d.]+$/.test(host)
	);
}

/** Tunnelname aus der Adresse, z. B. famhub-famhub-example-de */
export function tunnelName(/** @type {string} */ host) {
	return `famhub-${host.replace(/[^a-z0-9]+/g, '-')}`.slice(0, 63);
}

/** Mögliche Zonen einer Adresse, von der längsten zur kürzesten (ohne die Endung allein) */
export function zoneCandidates(/** @type {string} */ host) {
	const parts = host.split('.');
	/** @type {string[]} */
	const names = [];
	for (let i = 0; i < parts.length - 1; i++) names.push(parts.slice(i).join('.'));
	return names;
}

/**
 * Kleiner API-Client: wirft CloudflareError mit verständlicher Meldung.
 * @param {string} token
 * @param {{ fetch?: typeof fetch, base?: string }} [options]
 * @returns {Api}
 */
export function createApi(token, { fetch: fetchImpl = fetch, base = DEFAULT_API } = {}) {
	return async (method, path, body) => {
		/** @type {Response} */
		let res;
		try {
			res = await fetchImpl(base + path, {
				method,
				headers: {
					authorization: `Bearer ${token}`,
					...(body === undefined ? {} : { 'content-type': 'application/json' })
				},
				body: body === undefined ? undefined : JSON.stringify(body)
			});
		} catch (e) {
			throw new CloudflareError(
				`Cloudflare ist nicht erreichbar (${e instanceof Error ? e.message : String(e)}).`
			);
		}
		/** @type {CfResponse} */
		let data = {};
		try {
			/** @type {unknown} */
			const raw = await res.json();
			data = /** @type {CfResponse} */ (raw);
		} catch {
			// keine JSON-Antwort – unten als Fehler behandelt
		}
		if (!res.ok || data.success === false) {
			const detail = (data.errors ?? [])
				.map((e) => `${e.message ?? ''}${e.code ? ` (${e.code})` : ''}`)
				.join('; ');
			if (res.status === 401 || res.status === 403) {
				throw new CloudflareError(
					`Cloudflare lehnt den API-Token ab${detail ? `: ${detail}` : ''}. Er braucht die Rechte ` +
						'„Konto → Cloudflare Tunnel → Bearbeiten“ und „Zone → DNS → Bearbeiten“.'
				);
			}
			throw new CloudflareError(
				`Cloudflare-Fehler bei ${method} ${path.split('?')[0]}: ${detail || `HTTP ${res.status}`}`
			);
		}
		return data.result;
	};
}

/**
 * Zone (Domain im Cloudflare-Konto), zu der die Adresse gehört.
 * @param {Api} api
 * @param {string} host
 * @returns {Promise<Zone>}
 */
export async function findZone(api, host) {
	for (const name of zoneCandidates(host)) {
		const zones = /** @type {Zone[]} */ (
			await api('GET', `/zones?name=${encodeURIComponent(name)}`)
		);
		if (zones.length > 0) return zones[0];
	}
	throw new CloudflareError(
		`Zu ${host} gibt es keine Domain in diesem Cloudflare-Konto – oder der API-Token darf sie nicht sehen ` +
			'(„Zone → DNS → Bearbeiten“ für diese Domain).'
	);
}

/**
 * Tunnel anlegen oder vorhandenen weiterverwenden, Weiterleitung und DNS setzen.
 * @param {{ api: Api, host: string, replaceDns?: boolean, log?: (message: string) => void }} options
 * @returns {Promise<{ token: string, tunnelId: string, created: boolean, dns: 'created' | 'updated' | 'unchanged' }>}
 */
export async function setupTunnel({ api, host, replaceDns = false, log = () => {} }) {
	host = host.toLowerCase();
	if (!isHostname(host)) throw new CloudflareError(`Ungültige Adresse: ${host}`);

	const zone = await findZone(api, host);
	const account = zone.account.id;
	log(`Domain ${zone.name} gefunden.`);
	if (host.split('.').length - zone.name.split('.').length > 1) {
		log(
			`Achtung: Das kostenlose Zertifikat von Cloudflare gilt nur eine Ebene unter ${zone.name} ` +
				`(z. B. famhub.${zone.name}). Für ${host} braucht es ein eigenes Zertifikat.`
		);
	}

	// DNS vorab prüfen, damit nichts halb angelegt zurückbleibt
	const records = /** @type {DnsRecord[]} */ (
		await api('GET', `/zones/${zone.id}/dns_records?name=${encodeURIComponent(host)}`)
	);
	const name = tunnelName(host);
	const existing = /** @type {Tunnel[]} */ (
		await api(
			'GET',
			`/accounts/${account}/cfd_tunnel?name=${encodeURIComponent(name)}&is_deleted=false`
		)
	);
	const target = existing[0] ? `${existing[0].id}.cfargotunnel.com` : null;
	const foreign = records.find(
		(r) => !(r.type === 'CNAME' && target !== null && r.content === target)
	);
	if (foreign && !replaceDns) {
		throw new CloudflareError(
			`Für ${host} gibt es schon einen DNS-Eintrag (${foreign.type} → ${foreign.content}).`,
			'dns-exists'
		);
	}

	let tunnel = existing[0];
	const created = !tunnel;
	if (tunnel) {
		log(`Tunnel „${name}“ gibt es schon – wird weiterverwendet.`);
	} else {
		tunnel = /** @type {Tunnel} */ (
			await api('POST', `/accounts/${account}/cfd_tunnel`, { name, config_src: 'cloudflare' })
		);
		log(`Tunnel „${name}“ angelegt.`);
	}

	await api('PUT', `/accounts/${account}/cfd_tunnel/${tunnel.id}/configurations`, {
		config: { ingress: [{ hostname: host, service: SERVICE }, { service: 'http_status:404' }] }
	});
	log(`Weiterleitung ${host} → ${SERVICE} gesetzt.`);

	const content = `${tunnel.id}.cfargotunnel.com`;
	const record = { type: 'CNAME', name: host, content, proxied: true };
	/** @type {'created' | 'updated' | 'unchanged'} */
	let dns;
	const mine = records.find((r) => r.type === 'CNAME' && r.content === content && r.proxied);
	if (mine && records.length === 1) {
		dns = 'unchanged';
	} else {
		// Alles, was für diese Adresse sonst noch eingetragen ist, weicht dem Tunnel
		for (const r of records) await api('DELETE', `/zones/${zone.id}/dns_records/${r.id}`);
		await api('POST', `/zones/${zone.id}/dns_records`, record);
		dns = records.length > 0 ? 'updated' : 'created';
	}
	log(
		dns === 'unchanged'
			? `DNS-Eintrag ${host} zeigt schon auf den Tunnel.`
			: `DNS-Eintrag ${host} → Tunnel ${dns === 'created' ? 'angelegt' : 'ersetzt'}.`
	);

	const token = /** @type {string} */ (
		await api('GET', `/accounts/${account}/cfd_tunnel/${tunnel.id}/token`)
	);
	if (typeof token !== 'string' || token.length < 20) {
		throw new CloudflareError('Cloudflare hat kein Tunnel-Token geliefert.');
	}
	return { token, tunnelId: tunnel.id, created, dns };
}

async function main() {
	const host = (process.argv[2] ?? '').trim().toLowerCase();
	const token = process.env.CLOUDFLARE_API_TOKEN ?? '';
	if (!host || !token) {
		console.error('Aufruf: CLOUDFLARE_API_TOKEN=… node cloudflare-tunnel.mjs famhub.example.de');
		process.exit(2);
	}
	try {
		const result = await setupTunnel({
			api: createApi(token, { base: process.env.CLOUDFLARE_API_URL || DEFAULT_API }),
			host,
			replaceDns: process.env.CLOUDFLARE_REPLACE_DNS === '1',
			log: (message) => console.error(`  ${message}`)
		});
		process.stdout.write(`${result.token}\n`);
	} catch (e) {
		console.error(e instanceof Error ? e.message : String(e));
		process.exit(e instanceof CloudflareError && e.kind === 'dns-exists' ? 3 : 1);
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	await main();
}
