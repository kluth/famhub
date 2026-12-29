import { describe, expect, it } from 'vitest';
import { birthdaysIn, calendarYear, monthGrid, monthPhoto } from './photo-calendar.js';

describe('Fotokalender', () => {
	it('plant ab September das nächste Jahr', () => {
		expect(calendarYear('2026-12-29')).toBe(2027);
		expect(calendarYear('2027-03-01')).toBe(2027);
	});
	it('nimmt das festgelegte Foto, sonst die meisten Daumen', () => {
		const c = [
			{ id: 'a', takenAt: '2026-05-01', votes: 2, mine: false },
			{ id: 'b', takenAt: '2026-05-20', votes: 2, mine: true },
			{ id: 'c', takenAt: '2026-05-21', votes: 0, mine: false }
		];
		expect(monthPhoto(c, null)).toBe('b');
		expect(monthPhoto(c, 'a')).toBe('a');
		expect(monthPhoto([{ ...c[2] }], null)).toBeNull();
	});
	it('baut das Kalenderblatt ab Montag', () => {
		// Februar 2027 beginnt an einem Montag und hat 28 Tage
		expect(monthGrid(2027, 2)).toHaveLength(4);
		expect(monthGrid(2027, 2)[0]).toEqual([1, 2, 3, 4, 5, 6, 7]);
		// Mai 2027 beginnt an einem Samstag
		expect(monthGrid(2027, 5)[0]).toEqual([null, null, null, null, null, 1, 2]);
		expect(
			monthGrid(2027, 5)
				.at(-1)
				?.filter((d) => d !== null)
				.at(-1)
		).toBe(31);
	});
	it('zeigt Geburtstage im Monat', () => {
		expect(
			birthdaysIn(
				[
					{ name: 'Leo', birthday: '2019-05-03' },
					{ name: 'Mia', birthday: '2021-05-03' },
					{ name: 'Papa', birthday: '1985-07-10' },
					{ name: 'Gast', birthday: null }
				],
				5
			)
		).toEqual({ 3: ['Leo', 'Mia'] });
	});
});
