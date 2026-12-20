import { describe, expect, it } from 'vitest';
import {
	generatePairingCode,
	generateToken,
	hashSecret,
	hashToken,
	normalizePairingCode,
	safeEqual,
	verifySecret
} from './crypto';

describe('Tokens', () => {
	it('erzeugt lange, eindeutige, URL-sichere Tokens', () => {
		const a = generateToken();
		const b = generateToken();
		expect(a).not.toBe(b);
		expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
	});

	it('hasht deterministisch und vergleicht zeitkonstant', () => {
		expect(hashToken('abc')).toBe(hashToken('abc'));
		expect(hashToken('abc')).not.toBe(hashToken('abd'));
		expect(safeEqual('abc', 'abc')).toBe(true);
		expect(safeEqual('abc', 'abcd')).toBe(false);
	});
});

describe('Kopplungscodes', () => {
	it('enthält keine verwechselbaren Zeichen', () => {
		for (let i = 0; i < 200; i++) {
			expect(generatePairingCode()).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
		}
	});

	it('normalisiert Eingaben', () => {
		expect(normalizePairingCode(' abc-12 3 ')).toBe('ABC123');
	});
});

describe('Argon2', () => {
	it('verifiziert nur das richtige Geheimnis', async () => {
		const hashed = await hashSecret('1234');
		expect(await verifySecret(hashed, '1234')).toBe(true);
		expect(await verifySecret(hashed, '4321')).toBe(false);
		expect(await verifySecret('kein-hash', '1234')).toBe(false);
	});
});
