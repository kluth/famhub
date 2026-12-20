import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ ALLOW_PRIVATE_FETCH: false }));

const dnsAnswers = new Map<string, { address: string; family: number }[]>();
vi.mock('node:dns', async (original) => {
	const real = await original<typeof import('node:dns')>();
	return {
		...real,
		lookup: (
			host: string,
			_opts: unknown,
			cb: (err: Error | null, addresses: { address: string; family: number }[]) => void
		) => {
			const answer = dnsAnswers.get(host);
			if (answer) return cb(null, answer);
			cb(Object.assign(new Error('not found'), { code: 'ENOTFOUND' }), []);
		}
	};
});

const { fetchPublicText, guardedLookup, isBlockedAddress, normalizeFeedUrl } =
	await import('./safe-fetch');

describe('isBlockedAddress', () => {
	it('sperrt private, lokale und reservierte Adressen', () => {
		for (const ip of [
			'127.0.0.1',
			'127.255.255.254',
			'10.1.2.3',
			'172.16.0.1',
			'172.31.255.255',
			'192.168.178.1',
			'169.254.169.254',
			'100.64.0.1',
			'100.127.255.255',
			'0.0.0.0',
			'0.1.2.3',
			'192.0.0.1',
			'192.0.2.10',
			'198.18.0.1',
			'198.19.255.255',
			'198.51.100.7',
			'203.0.113.9',
			'224.0.0.1',
			'239.255.255.250',
			'240.0.0.1',
			'255.255.255.255',
			'::1',
			'::',
			'fd00::1',
			'fc00::1',
			'fe80::1',
			'febf::1',
			'fec0::1',
			'ff02::1',
			'2001:db8::1',
			'100::1',
			'64:ff9b::7f00:1',
			'kein-ip',
			''
		]) {
			expect(isBlockedAddress(ip), ip).toBe(true);
		}
	});

	it('erkennt IPv4 versteckt in IPv6 – auch hexadezimal, wie URLs sie schreiben', () => {
		for (const ip of [
			'::ffff:192.168.0.1',
			'::ffff:7f00:1', // 127.0.0.1
			'::ffff:a00:1', // 10.0.0.1
			'0:0:0:0:0:ffff:c0a8:101', // 192.168.1.1
			'::7f00:1', // IPv4-kompatibel
			'::127.0.0.1',
			'2002:c0a8:101::1', // 6to4 mit 192.168.1.1
			'2001:0:4136:e378::1' // Teredo
		]) {
			expect(isBlockedAddress(ip), ip).toBe(true);
		}
		// So schreibt Node die Adresse aus einer URL
		expect(isBlockedAddress(new URL('https://[::ffff:127.0.0.1]/').hostname.slice(1, -1))).toBe(
			true
		);
	});

	it('lässt öffentliche Adressen durch, auch direkt neben gesperrten Netzen', () => {
		for (const ip of [
			'1.1.1.1',
			'8.8.8.8',
			'9.255.255.255',
			'11.0.0.1',
			'100.63.255.255',
			'100.128.0.1',
			'126.255.255.255',
			'128.0.0.1',
			'169.253.255.255',
			'169.255.0.1',
			'172.15.255.255',
			'172.32.0.1',
			'192.167.255.255',
			'192.169.0.1',
			'198.17.255.255',
			'198.20.0.1',
			'223.255.255.255',
			'93.184.216.34',
			'2a00:1450:4001::200e',
			'2606:4700::1111',
			'::ffff:8.8.8.8',
			'2003::1'
		]) {
			expect(isBlockedAddress(ip), ip).toBe(false);
		}
	});
});

describe('normalizeFeedUrl', () => {
	it('macht aus webcal:// und webcals:// eine https-Adresse', () => {
		expect(normalizeFeedUrl('webcal://example.org/abfall.ics').href).toBe(
			'https://example.org/abfall.ics'
		);
		expect(normalizeFeedUrl('  WEBCALS://example.org/a.ics ').href).toBe(
			'https://example.org/a.ics'
		);
		expect(normalizeFeedUrl('https://example.org/x.ics?y=1').search).toBe('?y=1');
	});

	it('lehnt http, andere Protokolle und Zugangsdaten ab', () => {
		expect(() => normalizeFeedUrl('http://example.org/a.ics')).toThrow(
			'Bitte eine https-Adresse angeben.'
		);
		expect(() => normalizeFeedUrl('file:///etc/passwd')).toThrow('https');
		expect(() => normalizeFeedUrl('ftp://example.org/a.ics')).toThrow('https');
		expect(() => normalizeFeedUrl('https://user:pw@example.org/a.ics')).toThrow('Zugangsdaten');
		expect(() => normalizeFeedUrl('https://user@example.org/a.ics')).toThrow('Zugangsdaten');
		expect(() => normalizeFeedUrl('https://:pw@example.org/a.ics')).toThrow('Zugangsdaten');
		expect(() => normalizeFeedUrl('kein link')).toThrow('Das ist keine gültige Adresse.');
	});
});

describe('guardedLookup (DNS-Rebinding)', () => {
	const run = (host: string, all: boolean) =>
		new Promise<{ err: Error | null; address: unknown; family?: number }>((resolve) =>
			guardedLookup(host, { all }, (err, address, family) => resolve({ err, address, family }))
		);

	it('verbindet nicht, wenn auch nur eine Adresse ins lokale Netz zeigt', async () => {
		dnsAnswers.set('rebind.example', [
			{ address: '93.184.216.34', family: 4 },
			{ address: '192.168.178.1', family: 4 }
		]);
		dnsAnswers.set('leer.example', []);
		for (const all of [true, false]) {
			expect((await run('rebind.example', all)).err?.message).toContain('lokale Netz');
			expect((await run('leer.example', all)).err?.message).toContain('lokale Netz');
		}
		expect((await run('gibt-es-nicht.example', true)).err).toMatchObject({ code: 'ENOTFOUND' });
	});

	it('gibt öffentliche Adressen in beiden Aufrufformen weiter', async () => {
		dnsAnswers.set('ok.example', [
			{ address: '2606:4700::1111', family: 6 },
			{ address: '1.1.1.1', family: 4 }
		]);
		expect(await run('ok.example', true)).toEqual({
			err: null,
			address: dnsAnswers.get('ok.example'),
			family: undefined
		});
		expect(await run('ok.example', false)).toEqual({
			err: null,
			address: '2606:4700::1111',
			family: 6
		});
	});
});

describe('fetchPublicText ohne Zugriff aufs lokale Netz', () => {
	it('lehnt lokale Ziele ab, bevor eine Verbindung aufgebaut wird', async () => {
		dnsAnswers.set('intern.example', [{ address: '10.0.0.5', family: 4 }]);
		for (const url of [
			'https://127.0.0.1:1/a.ics',
			'https://[::1]:1/a.ics',
			'https://[::ffff:127.0.0.1]:1/a.ics',
			'https://[::ffff:a00:1]:1/a.ics',
			'https://2130706433:1/a.ics', // 127.0.0.1 als Zahl
			'https://0x7f.1:1/a.ics',
			'https://intern.example:1/a.ics'
		]) {
			await expect(fetchPublicText(url), url).rejects.toThrow(
				'Diese Adresse zeigt ins lokale Netz und ist nicht erlaubt.'
			);
		}
	});

	it('meldet unbekannte Server verständlich', async () => {
		await expect(fetchPublicText('https://gibt-es-nicht.example/a.ics')).rejects.toThrow(
			'Der Server „gibt-es-nicht.example“ ist nicht erreichbar.'
		);
	});
});
