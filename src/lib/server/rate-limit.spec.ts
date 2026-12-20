import { describe, expect, it } from 'vitest';
import { RateLimiter, clientAddress } from './rate-limit';

describe('RateLimiter', () => {
	it('blockiert nach max Versuchen im Zeitfenster und gibt danach wieder frei', () => {
		const limiter = new RateLimiter(3, 1000);
		expect(limiter.consume('ip', 0)).toBe(true);
		expect(limiter.consume('ip', 10)).toBe(true);
		expect(limiter.consume('ip', 20)).toBe(true);
		expect(limiter.consume('ip', 30)).toBe(false);
		expect(limiter.consume('andere-ip', 30)).toBe(true);
		expect(limiter.consume('ip', 1001)).toBe(true);
	});
});

describe('RateLimiter.refund', () => {
	it('zählt erfolgreiche Versuche nicht, Fehlversuche schon', () => {
		const limiter = new RateLimiter(2, 1000);
		for (let i = 0; i < 5; i++) {
			expect(limiter.consume('ip', 10)).toBe(true);
			limiter.refund('ip', 10);
		}
		expect(limiter.consume('ip', 10)).toBe(true);
		expect(limiter.consume('ip', 10)).toBe(true);
		expect(limiter.consume('ip', 10)).toBe(false);
		// Ein Erfolg nimmt nur den eigenen Versuch zurück, nicht die Fehlversuche
		limiter.refund('ip', 10);
		expect(limiter.consume('ip', 10)).toBe(false);
	});
});

describe('clientAddress', () => {
	it('fällt ohne Proxy-Header auf einen gemeinsamen Zähler zurück', () => {
		expect(clientAddress({ getClientAddress: () => '203.0.113.5' })).toBe('203.0.113.5');
		expect(
			clientAddress({
				getClientAddress: () => {
					throw new Error('Address header was specified but is absent');
				}
			})
		).toBe('ohne-adresse');
	});
});
