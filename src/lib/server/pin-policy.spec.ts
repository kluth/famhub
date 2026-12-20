import { describe, expect, it } from 'vitest';
import { lockDurationMs } from './pin-policy';

describe('PIN-Sperre', () => {
	it('erlaubt 4 Fehlversuche ohne Sperre', () => {
		for (let i = 0; i < 5; i++) expect(lockDurationMs(i)).toBe(0);
	});

	it('sperrt ab dem 5. Fehlversuch und verdoppelt bis max. 1 Stunde', () => {
		expect(lockDurationMs(5)).toBe(60_000);
		expect(lockDurationMs(6)).toBe(120_000);
		expect(lockDurationMs(7)).toBe(240_000);
		expect(lockDurationMs(30)).toBe(60 * 60_000);
	});
});
