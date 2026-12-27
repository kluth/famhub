import { describe, expect, it } from 'vitest';
import { careDays, careGaps, gapNotice, upcomingGaps } from './holiday-care.js';

const summer = [{ start: '2027-07-29', end: '2027-08-08' }];

describe('Ferienbetreuung (P7)', () => {
	it('Werktage in den Ferien, ohne Wochenende', () => {
		expect(careDays(summer, '2027-07-01', '2027-08-31')).toEqual([
			'2027-07-29',
			'2027-07-30',
			'2027-08-02',
			'2027-08-03',
			'2027-08-04',
			'2027-08-05',
			'2027-08-06'
		]);
		// Fenster schneidet die Ferien ab
		expect(careDays(summer, '2027-08-05', '2027-08-31')).toEqual(['2027-08-05', '2027-08-06']);
	});

	it('ohne Feiertage (Reformationstag in Niedersachsen)', () => {
		const autumn = [{ start: '2027-10-28', end: '2027-11-02' }];
		expect(careDays(autumn, '2027-10-01', '2027-11-30', 'NI')).toEqual([
			'2027-10-28',
			'2027-10-29',
			'2027-11-01',
			'2027-11-02'
		]);
	});

	it('Lücken: weder eingeteilt noch im Urlaub', () => {
		const days = ['2027-08-02', '2027-08-03'];
		const gaps = careGaps(
			days,
			['lina', 'ben'],
			[{ childId: 'lina', day: '2027-08-02' }],
			[{ childId: 'ben', day: '2027-08-03' }]
		);
		expect(gaps).toEqual([
			{ day: '2027-08-02', childIds: ['ben'] },
			{ day: '2027-08-03', childIds: ['lina'] }
		]);
		expect(upcomingGaps(gaps, '2027-07-26')).toEqual([{ day: '2027-08-02', childIds: ['ben'] }]);
		expect(upcomingGaps(gaps, '2027-08-03')).toEqual([]);
	});

	it('Warnung als Text', () => {
		const names = new Map([['ben', 'Ben']]);
		expect(gapNotice([{ day: '2027-08-02', childIds: ['ben'] }], names)).toEqual({
			title: '🏖️ Ferienbetreuung: noch offen',
			body: 'Mo 2.8.: Ben. Im Plan eintragen oder Oma per Link fragen.'
		});
		expect(gapNotice([], names)).toBeNull();
	});
});
