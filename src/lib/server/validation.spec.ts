import { describe, expect, it } from 'vitest';
import { FormError, email, optionalNumber, password, safeRedirectTarget, str } from './validation';

function fd(values: Record<string, string>) {
	const form = new FormData();
	for (const [k, v] of Object.entries(values)) form.set(k, v);
	return form;
}

describe('Formularvalidierung', () => {
	it('trimmt Strings und prüft Längen', () => {
		expect(str(fd({ name: '  Lena ' }), 'name')).toBe('Lena');
		expect(() => str(fd({ name: '' }), 'name', { label: 'Name' })).toThrow('Name fehlt.');
		expect(str(fd({}), 'note', { optional: true })).toBe('');
		expect(() => str(fd({ name: 'x'.repeat(5) }), 'name', { max: 4 })).toThrow(FormError);
	});

	it('normalisiert E-Mails und prüft Passwörter', () => {
		expect(email(fd({ email: ' Mama@Example.DE ' }))).toBe('mama@example.de');
		expect(() => email(fd({ email: 'kein-at' }))).toThrow(FormError);
		expect(() => password(fd({ password: 'kurz' }))).toThrow(FormError);
		expect(password(fd({ password: 'lang-genug-123' }))).toBe('lang-genug-123');
	});

	it('liest optionale Zahlen mit Komma', () => {
		const opts = { min: -90, max: 90, label: 'Breite' };
		expect(optionalNumber(fd({ lat: '52,52' }), 'lat', opts)).toBe(52.52);
		expect(optionalNumber(fd({ lat: '' }), 'lat', opts)).toBeNull();
		expect(() => optionalNumber(fd({ lat: '120' }), 'lat', opts)).toThrow(FormError);
	});
});

describe('safeRedirectTarget', () => {
	it('lässt nur eigene relative Pfade zu', () => {
		expect(safeRedirectTarget('/app/members')).toBe('/app/members');
		expect(safeRedirectTarget('//evil.com')).toBe('/app');
		expect(safeRedirectTarget('/\\evil.com')).toBe('/app');
		expect(safeRedirectTarget('https://evil.com')).toBe('/app');
		expect(safeRedirectTarget(null)).toBe('/app');
	});
});
