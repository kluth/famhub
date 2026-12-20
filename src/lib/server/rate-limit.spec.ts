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

describe('RateLimiter – Ränder', () => {
	it('beginnt genau mit Ablauf des Fensters ein neues', () => {
		const limiter = new RateLimiter(1, 1000);
		expect(limiter.consume('ip', 0)).toBe(true);
		expect(limiter.consume('ip', 999)).toBe(false);
		expect(limiter.consume('ip', 1000)).toBe(true);
		expect(limiter.consume('ip', 1001)).toBe(false);
	});

	it('reset gibt einen Schlüssel sofort frei', () => {
		const limiter = new RateLimiter(1, 1000);
		limiter.consume('ip', 0);
		expect(limiter.consume('ip', 1)).toBe(false);
		limiter.reset('ip');
		expect(limiter.consume('ip', 2)).toBe(true);
	});

	it('refund wirkt nur im laufenden Fenster und nie unter null', () => {
		const limiter = new RateLimiter(1, 1000);
		limiter.refund('unbekannt', 0); // kein Fehler
		limiter.consume('ip', 0);
		limiter.refund('ip', 0);
		limiter.refund('ip', 0); // schon bei 0
		expect(limiter.consume('ip', 1)).toBe(true);
		expect(limiter.consume('ip', 2)).toBe(false);
		// Abgelaufenes Fenster: refund ändert nichts mehr, der nächste Versuch startet neu
		limiter.refund('ip', 1000);
		expect(limiter.consume('ip', 1000)).toBe(true);
		expect(limiter.consume('ip', 1001)).toBe(false);
	});

	it('räumt abgelaufene Schlüssel auf, sobald sehr viele gemerkt sind', () => {
		const limiter = new RateLimiter(5, 1000);
		for (let i = 0; i < 9_998; i++) limiter.consume(`a${i}`, 0);
		limiter.consume('frisch', 2000); // unter 10 000: noch kein Aufräumen
		expect(limiter.size).toBe(9_999);
		limiter.consume('noch-einer', 2000);
		expect(limiter.size).toBe(2);
		// Laufende Fenster bleiben erhalten
		expect(limiter.consume('frisch', 2001)).toBe(true);
	});
});
