import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ ALLOW_PRIVATE_FETCH: false }));

const { isBlockedAddress, normalizeFeedUrl } = await import('./safe-fetch');

describe('isBlockedAddress', () => {
	it('sperrt private, lokale und reservierte Adressen', () => {
		for (const ip of [
			'127.0.0.1',
			'10.1.2.3',
			'172.16.0.1',
			'172.31.255.255',
			'192.168.178.1',
			'169.254.169.254',
			'100.64.0.1',
			'0.0.0.0',
			'224.0.0.1',
			'::1',
			'::',
			'fd00::1',
			'fe80::1',
			'::ffff:192.168.0.1',
			'kein-ip'
		]) {
			expect(isBlockedAddress(ip), ip).toBe(true);
		}
	});

	it('lässt öffentliche Adressen durch', () => {
		for (const ip of ['1.1.1.1', '172.32.0.1', '93.184.216.34', '2a00:1450:4001::200e']) {
			expect(isBlockedAddress(ip), ip).toBe(false);
		}
	});
});

describe('normalizeFeedUrl', () => {
	it('macht aus webcal:// eine https-Adresse', () => {
		expect(normalizeFeedUrl('webcal://example.org/abfall.ics').href).toBe(
			'https://example.org/abfall.ics'
		);
	});

	it('lehnt http, andere Protokolle und Zugangsdaten ab', () => {
		expect(() => normalizeFeedUrl('http://example.org/a.ics')).toThrow('https');
		expect(() => normalizeFeedUrl('file:///etc/passwd')).toThrow('https');
		expect(() => normalizeFeedUrl('https://user:pw@example.org/a.ics')).toThrow('Zugangsdaten');
		expect(() => normalizeFeedUrl('kein link')).toThrow('gültige');
	});
});
