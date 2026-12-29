import { describe, expect, it } from 'vitest';
import { isCheckKey, nextStep, parseOption, parseVote, sortOptions } from './schoolchange';

const form = (v: Record<string, string>) => (k: string) => v[k] ?? '';

describe('Schulwechsel', () => {
	it('prüft eine Schule', () => {
		expect(
			parseOption(
				form({
					name: '  Gymnasium   am Park ',
					way: 'Bus 12',
					wayMinutes: '25',
					openDay: '2027-01-16',
					openTime: '10:00',
					registerBy: '2027-02-20',
					parentNote: 'Gute Bläserklasse'
				})
			)
		).toEqual({
			name: 'Gymnasium am Park',
			way: 'Bus 12',
			wayMinutes: 25,
			openDay: '2027-01-16',
			openTime: '10:00',
			registerBy: '2027-02-20',
			parentNote: 'Gute Bläserklasse'
		});
		// Uhrzeit ohne Tag zählt nicht
		expect(parseOption(form({ name: 'GS', openTime: '10:00' })).openTime).toBe(null);
		expect(() => parseOption(form({}))).toThrow('Wie heißt die Schule?');
		expect(() => parseOption(form({ name: 'x'.repeat(61) }))).toThrow('höchstens 60');
		expect(() => parseOption(form({ name: 'GS', wayMinutes: '0' }))).toThrow('Minuten');
		expect(() => parseOption(form({ name: 'GS', wayMinutes: '2.5' }))).toThrow('Minuten');
		expect(() => parseOption(form({ name: 'GS', openDay: '16.1.' }))).toThrow('Datum');
		expect(() =>
			parseOption(form({ name: 'GS', openDay: '2027-01-16', openTime: '25:00' }))
		).toThrow('Uhrzeit');
	});

	it('Daumen und Checkliste', () => {
		expect(parseVote('1')).toBe(1);
		expect(parseVote('-1')).toBe(-1);
		expect(parseVote('7')).toBe(0);
		expect(isCheckKey('papers')).toBe(true);
		expect(isCheckKey('nope')).toBe(false);
	});

	it('der nächste Schritt und die Reihenfolge', () => {
		const today = '2027-01-10';
		const a = { name: 'B-Schule', openDay: '2027-01-20', registerBy: '2027-01-15' };
		const b = { name: 'A-Schule', openDay: '2027-01-05', registerBy: null };
		const c = { name: 'C-Schule', openDay: '2027-01-12', registerBy: '2027-03-01' };
		expect(nextStep(a, today)).toEqual({ day: '2027-01-15', label: 'Anmeldung bis' });
		expect(nextStep(b, today)).toBe(null);
		expect(nextStep(c, today)).toEqual({ day: '2027-01-12', label: 'Tag der offenen Tür' });
		expect(sortOptions([a, b, c], today).map((o) => o.name)).toEqual([
			'C-Schule',
			'B-Schule',
			'A-Schule'
		]);
	});
});
