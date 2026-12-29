import { describe, expect, it } from 'vitest';
import { csrfForbidden } from './csrf.js';

const base = {
	method: 'POST',
	contentType: 'application/x-www-form-urlencoded',
	origin: 'https://famhub.example.de',
	selfOrigin: 'https://famhub.example.de',
	extra: [] as string[]
};

describe('CSRF', () => {
	it('eigener Ursprung ist erlaubt', () => {
		expect(csrfForbidden(base)).toBe(false);
	});
	it('fremde Formulare sind verboten', () => {
		expect(csrfForbidden({ ...base, origin: 'https://evil.example' })).toBe(true);
		expect(csrfForbidden({ ...base, origin: null })).toBe(true);
		expect(
			csrfForbidden({
				...base,
				origin: 'https://evil.example',
				contentType: 'multipart/form-data; boundary=x'
			})
		).toBe(true);
		expect(csrfForbidden({ ...base, origin: 'https://evil.example', contentType: null })).toBe(
			true
		);
		expect(
			csrfForbidden({ ...base, origin: 'https://evil.example', contentType: 'Text/Plain' })
		).toBe(true);
		expect(csrfForbidden({ ...base, origin: 'x', contentType: 'text/ping' })).toBe(true);
		expect(csrfForbidden({ ...base, origin: 'x', method: 'DELETE' })).toBe(true);
	});
	it('JSON und GET brauchen keine Prüfung', () => {
		expect(csrfForbidden({ ...base, origin: 'x', contentType: 'application/json' })).toBe(false);
		expect(csrfForbidden({ ...base, origin: 'x', method: 'GET' })).toBe(false);
	});
	it('die lokale Ausweichadresse ist erlaubt', () => {
		const local = { ...base, origin: 'http://192.168.1.10:3000' };
		expect(csrfForbidden(local)).toBe(true);
		expect(csrfForbidden({ ...local, extra: ['http://192.168.1.10:3000'] })).toBe(false);
	});
});
