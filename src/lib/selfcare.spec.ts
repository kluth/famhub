import { describe, expect, it } from 'vitest';
import { selfcareContact, selfcareStep, selfcareTitle } from './selfcare';

describe('Kinder-Selbstständig-Modus (P16)', () => {
	it('sagt, wer krank ist', () => {
		expect(selfcareTitle(['Mama', 'Papa'])).toBe('Mama und Papa sind krank – heute helft ihr mit!');
		expect(selfcareTitle(['Mama', 'Papa', 'Opa'])).toBe(
			'Mama, Papa und Opa sind krank – heute helft ihr mit!'
		);
		expect(selfcareTitle(['Papa'])).toBe('Papa ist krank – heute helft ihr mit!');
	});

	it('führt je Tageszeit', () => {
		expect(selfcareStep(7 * 60, null)).toMatch(/^Anziehen/);
		expect(selfcareStep(9 * 60 + 59, null)).toMatch(/^Anziehen/);
		expect(selfcareStep(10 * 60, 'Nudeln')).toBe(
			'Mittagessen: Nudeln. Fragt, ob jemand Tee oder Wasser braucht.'
		);
		expect(selfcareStep(13 * 60, null)).toMatch(/^Mittagessen: Brot, Rohkost und Obst/);
		expect(selfcareStep(14 * 60, null)).toMatch(/^Ruhig spielen/);
		expect(selfcareStep(18 * 60, null)).toMatch(/^Abendbrot/);
	});

	it('nennt den Notfall-Kontakt', () => {
		expect(selfcareContact({ name: 'Oma', phone: '0171 1' })).toBe(
			'Im Notfall: Oma (0171 1) oder 112'
		);
		expect(selfcareContact(null)).toBe('Im Notfall: 112');
	});
});
