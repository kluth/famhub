import { describe, expect, it } from 'vitest';
import {
	CloudflareError,
	createApi,
	isHostname,
	setupTunnel,
	tunnelName,
	zoneCandidates
} from './cloudflare-tunnel.mjs';

/** fetch-Ersatz: createApi ruft immer mit der URL als Text auf */
function fakeFetch(handler: (url: string, init?: RequestInit) => Response): typeof fetch {
	return ((url: string, init?: RequestInit) => {
		try {
			return Promise.resolve(handler(url, init));
		} catch (e) {
			return Promise.reject(e instanceof Error ? e : new Error(String(e)));
		}
	}) as typeof fetch;
}

type Record = { id: string; type: string; name: string; content: string; proxied?: boolean };
type Call = { method: string; path: string; body?: unknown };

/** Kleines Cloudflare im Speicher: eine Zone example.de, Tunnel und DNS-Einträge */
function fakeCloudflare(
	options: {
		records?: Record[];
		tunnels?: { id: string; name: string }[];
		status?: number;
		zoneName?: string;
	} = {}
) {
	const records = [...(options.records ?? [])];
	const tunnels = [...(options.tunnels ?? [])];
	const calls: Call[] = [];
	let configuration: unknown = null;
	let next = 1;
	const zoneName = options.zoneName ?? 'example.de';

	const fetchImpl = fakeFetch((url, init) => {
		const u = new URL(url);
		const path = u.pathname.replace('/client/v4', '');
		const method = init?.method ?? 'GET';
		const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
		calls.push({ method, path: path + u.search, body });
		const ok = (result: unknown) =>
			new Response(JSON.stringify({ success: true, errors: [], result }), { status: 200 });
		if (options.status) {
			return new Response(
				JSON.stringify({
					success: false,
					errors: [{ code: 10000, message: 'Authentication error' }]
				}),
				{ status: options.status }
			);
		}
		if (init?.headers && (init.headers as { [k: string]: string }).authorization !== 'Bearer t0k')
			return new Response('{}', { status: 400 });

		if (path === '/zones') {
			const name = u.searchParams.get('name');
			return ok(name === zoneName ? [{ id: 'z1', name, account: { id: 'acc' } }] : []);
		}
		if (path === '/zones/z1/dns_records' && method === 'GET') {
			return ok(records.filter((r) => r.name === u.searchParams.get('name')));
		}
		if (path === '/zones/z1/dns_records' && method === 'POST') {
			const r = { id: `r${next++}`, ...(body as Omit<Record, 'id'>) };
			records.push(r);
			return ok(r);
		}
		const del = path.match(/^\/zones\/z1\/dns_records\/(.+)$/);
		if (del && method === 'DELETE') {
			records.splice(
				records.findIndex((r) => r.id === del[1]),
				1
			);
			return ok({ id: del[1] });
		}
		if (path === '/accounts/acc/cfd_tunnel' && method === 'GET') {
			expect(u.searchParams.get('is_deleted')).toBe('false');
			return ok(tunnels.filter((t) => t.name === u.searchParams.get('name')));
		}
		if (path === '/accounts/acc/cfd_tunnel' && method === 'POST') {
			const t = { id: `tun${next++}`, name: (body as { name: string }).name };
			tunnels.push(t);
			return ok(t);
		}
		const conf = path.match(/^\/accounts\/acc\/cfd_tunnel\/(.+)\/configurations$/);
		if (conf && method === 'PUT') {
			configuration = body;
			return ok({});
		}
		const tok = path.match(/^\/accounts\/acc\/cfd_tunnel\/(.+)\/token$/);
		if (tok) return ok(`eyJ-token-for-${tok[1]}-xxxxxxxxxxxxxxxx`);
		return new Response(JSON.stringify({ success: false, errors: [{ message: 'not found' }] }), {
			status: 404
		});
	});

	return {
		api: createApi('t0k', { fetch: fetchImpl }),
		calls,
		records,
		tunnels,
		configuration: () => configuration
	};
}

describe('Hilfsfunktionen', () => {
	it('erkennt gültige Adressen', () => {
		expect(isHostname('famhub.example.de')).toBe(true);
		expect(isHostname('example.de')).toBe(true);
		expect(isHostname('famhub')).toBe(false);
		expect(isHostname('192.168.1.10')).toBe(false);
		expect(isHostname('-x.example.de')).toBe(false);
		expect(isHostname('x-.example.de')).toBe(false);
		expect(isHostname('https://famhub.example.de')).toBe(false);
		expect(isHostname('a..b.de')).toBe(false);
		expect(isHostname(`${'a'.repeat(64)}.de`)).toBe(false);
		expect(isHostname(`${'a.'.repeat(126)}de`)).toBe(false);
		expect(isHostname(`${'a.'.repeat(125)}de`)).toBe(true);
	});

	it('leitet Tunnelname und mögliche Zonen ab', () => {
		expect(tunnelName('famhub.example.de')).toBe('famhub-famhub-example-de');
		expect(tunnelName(`${'a'.repeat(80)}.de`)).toHaveLength(63);
		expect(zoneCandidates('a.b.example.co.uk')).toEqual([
			'a.b.example.co.uk',
			'b.example.co.uk',
			'example.co.uk',
			'co.uk'
		]);
		expect(zoneCandidates('example.de')).toEqual(['example.de']);
	});
});

describe('setupTunnel', () => {
	it('legt Tunnel, Weiterleitung und DNS an und liefert das Token', async () => {
		const cf = fakeCloudflare();
		const log: string[] = [];
		const result = await setupTunnel({
			api: cf.api,
			host: 'FamHub.Example.de',
			log: (m) => log.push(m)
		});
		expect(result).toEqual({
			token: 'eyJ-token-for-tun1-xxxxxxxxxxxxxxxx',
			tunnelId: 'tun1',
			created: true,
			dns: 'created'
		});
		expect(cf.tunnels).toEqual([{ id: 'tun1', name: 'famhub-famhub-example-de' }]);
		expect(cf.configuration()).toEqual({
			config: {
				ingress: [
					{ hostname: 'famhub.example.de', service: 'http://app:3000' },
					{ service: 'http_status:404' }
				]
			}
		});
		expect(cf.records).toEqual([
			{
				id: 'r2',
				type: 'CNAME',
				name: 'famhub.example.de',
				content: 'tun1.cfargotunnel.com',
				proxied: true
			}
		]);
		const post = cf.calls.find((c) => c.method === 'POST' && c.path === '/accounts/acc/cfd_tunnel');
		expect(post?.body).toEqual({ name: 'famhub-famhub-example-de', config_src: 'cloudflare' });
		expect(log).toEqual([
			'Domain example.de gefunden.',
			'Tunnel „famhub-famhub-example-de“ angelegt.',
			'Weiterleitung famhub.example.de → http://app:3000 gesetzt.',
			'DNS-Eintrag famhub.example.de → Tunnel angelegt.'
		]);
	});

	it('findet die Zone auch für tiefere Subdomains', async () => {
		const cf = fakeCloudflare();
		const log: string[] = [];
		const result = await setupTunnel({
			api: cf.api,
			host: 'a.b.example.de',
			log: (m) => log.push(m)
		});
		expect(result.created).toBe(true);
		expect(log[1]).toMatch(
			/^Achtung: .* nur eine Ebene unter example\.de .* Für a\.b\.example\.de/
		);
		expect(cf.calls.filter((c) => c.path.startsWith('/zones?')).map((c) => c.path)).toEqual([
			'/zones?name=a.b.example.de',
			'/zones?name=b.example.de',
			'/zones?name=example.de'
		]);
	});

	it('verwendet beim zweiten Lauf denselben Tunnel und lässt DNS in Ruhe', async () => {
		const cf = fakeCloudflare();
		await setupTunnel({ api: cf.api, host: 'famhub.example.de' });
		const before = cf.calls.length;
		const log: string[] = [];
		const again = await setupTunnel({
			api: cf.api,
			host: 'famhub.example.de',
			log: (m) => log.push(m)
		});
		expect(again).toMatchObject({ tunnelId: 'tun1', created: false, dns: 'unchanged' });
		expect(cf.tunnels).toHaveLength(1);
		expect(cf.records).toHaveLength(1);
		const later = cf.calls.slice(before);
		expect(later.some((c) => c.method === 'POST' || c.method === 'DELETE')).toBe(false);
		expect(log).toContain(
			'Tunnel „famhub-famhub-example-de“ gibt es schon – wird weiterverwendet.'
		);
		expect(log).toContain('DNS-Eintrag famhub.example.de zeigt schon auf den Tunnel.');
	});

	it('überschreibt einen fremden DNS-Eintrag nur auf Wunsch', async () => {
		const records = [
			{ id: 'old', type: 'A', name: 'famhub.example.de', content: '203.0.113.7', proxied: false }
		];
		const cf = fakeCloudflare({ records });
		const error = await setupTunnel({ api: cf.api, host: 'famhub.example.de' }).catch(
			(e: unknown) => e
		);
		expect(error).toBeInstanceOf(CloudflareError);
		expect((error as CloudflareError).kind).toBe('dns-exists');
		expect((error as Error).message).toContain('A → 203.0.113.7');
		// Nichts angelegt
		expect(cf.tunnels).toHaveLength(0);

		const log: string[] = [];
		const result = await setupTunnel({
			api: cf.api,
			host: 'famhub.example.de',
			replaceDns: true,
			log: (m) => log.push(m)
		});
		expect(log.some((m) => m.startsWith('Achtung'))).toBe(false);
		expect(log).toContain('DNS-Eintrag famhub.example.de → Tunnel ersetzt.');
		expect(result.dns).toBe('updated');
		expect(cf.records).toEqual([
			expect.objectContaining({ type: 'CNAME', content: `${result.tunnelId}.cfargotunnel.com` })
		]);
	});

	it('repariert einen nicht proxierten Eintrag des eigenen Tunnels', async () => {
		const cf = fakeCloudflare({
			tunnels: [{ id: 'tunX', name: 'famhub-famhub-example-de' }],
			records: [
				{
					id: 'mine',
					type: 'CNAME',
					name: 'famhub.example.de',
					content: 'tunX.cfargotunnel.com',
					proxied: false
				}
			]
		});
		const result = await setupTunnel({ api: cf.api, host: 'famhub.example.de' });
		expect(result).toMatchObject({ tunnelId: 'tunX', created: false, dns: 'updated' });
		expect(cf.records).toEqual([expect.objectContaining({ proxied: true })]);
	});

	it('meldet eine fehlende Domain verständlich', async () => {
		const cf = fakeCloudflare({ zoneName: 'anders.de' });
		await expect(setupTunnel({ api: cf.api, host: 'famhub.example.de' })).rejects.toThrow(
			/keine Domain in diesem Cloudflare-Konto/
		);
	});

	it('lehnt ungültige Adressen ab, bevor etwas passiert', async () => {
		const cf = fakeCloudflare();
		await expect(setupTunnel({ api: cf.api, host: 'famhub' })).rejects.toThrow(
			'Ungültige Adresse: famhub'
		);
		expect(cf.calls).toHaveLength(0);
	});
});

describe('createApi', () => {
	it('erklärt fehlende Rechte', async () => {
		const cf = fakeCloudflare({ status: 403 });
		await expect(cf.api('GET', '/zones?name=x')).rejects.toThrow(
			/lehnt den API-Token ab: Authentication error \(10000\).*Cloudflare Tunnel → Bearbeiten/
		);
	});

	it('meldet andere Fehler mit Pfad, aber ohne Abfrage', async () => {
		const api = createApi('t', {
			fetch: fakeFetch(
				() =>
					new Response(JSON.stringify({ success: false, errors: [{ message: 'kaputt' }] }), {
						status: 500
					})
			)
		});
		await expect(api('GET', '/zones?name=geheim')).rejects.toThrow(
			'Cloudflare-Fehler bei GET /zones: kaputt'
		);
		const empty = createApi('t', {
			fetch: fakeFetch(() => new Response('kein json', { status: 502 }))
		});
		await expect(empty('GET', '/x')).rejects.toThrow('Cloudflare-Fehler bei GET /x: HTTP 502');
	});

	it('meldet ein unerreichbares Cloudflare', async () => {
		const api = createApi('t', {
			fetch: fakeFetch(() => {
				throw new Error('getaddrinfo ENOTFOUND');
			})
		});
		await expect(api('GET', '/zones')).rejects.toThrow(
			'Cloudflare ist nicht erreichbar (getaddrinfo ENOTFOUND).'
		);
	});

	it('schickt Token und JSON-Körper mit', async () => {
		let seen: { url: string; init?: RequestInit } | null = null;
		const api = createApi('abc', {
			base: 'https://cf.test/v4',
			fetch: fakeFetch((url, init) => {
				seen = { url, init };
				return new Response(JSON.stringify({ success: true, result: 42 }));
			})
		});
		expect(await api('POST', '/x', { a: 1 })).toBe(42);
		expect(seen).toEqual({
			url: 'https://cf.test/v4/x',
			init: {
				method: 'POST',
				headers: { authorization: 'Bearer abc', 'content-type': 'application/json' },
				body: '{"a":1}'
			}
		});
		await api('GET', '/y');
		expect(seen!.init).toEqual({
			method: 'GET',
			headers: { authorization: 'Bearer abc' },
			body: undefined
		});
	});
});
