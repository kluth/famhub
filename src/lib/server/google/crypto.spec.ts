import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../settings.js', () => ({ initSetting: vi.fn() }));
vi.mock('./config.js', () => ({ getGoogleConfig: vi.fn() }));

const { TokenKeyError, isLegacyToken, legacyKey, openWith, sealWith } = await import('./crypto.js');

describe('Token-Verschlüsselung', () => {
	const key = randomBytes(32);

	it('verschlüsselt und entschlüsselt mit demselben Schlüssel', () => {
		const sealed = sealWith(key, 'v2', 'refresh-token-123');
		expect(sealed.startsWith('v2.')).toBe(true);
		expect(sealed).not.toContain('refresh-token-123');
		expect(openWith(key, sealed)).toBe('refresh-token-123');
	});

	it('jedes Mal ein anderes Ergebnis (zufälliger IV)', () => {
		expect(sealWith(key, 'v2', 'x')).not.toBe(sealWith(key, 'v2', 'x'));
	});

	it('falscher Schlüssel oder veränderte Daten werden erkannt', () => {
		const sealed = sealWith(key, 'v2', 'geheim');
		expect(() => openWith(randomBytes(32), sealed)).toThrow(TokenKeyError);
		const parts = sealed.split('.');
		parts[3] = Buffer.from('anders').toString('base64url');
		expect(() => openWith(key, parts.join('.'))).toThrow(TokenKeyError);
		expect(() => openWith(key, 'v2.kaputt')).toThrow(TokenKeyError);
	});

	it('altes Format (v1) mit Schlüssel aus dem Client-Secret', () => {
		const sealed = sealWith(legacyKey('mein-secret'), 'v1', 'alt');
		expect(isLegacyToken(sealed)).toBe(true);
		expect(openWith(legacyKey('mein-secret'), sealed)).toBe('alt');
		expect(() => openWith(legacyKey('anderes-secret'), sealed)).toThrow(TokenKeyError);
		expect(isLegacyToken(sealWith(key, 'v2', 'neu'))).toBe(false);
	});
});
