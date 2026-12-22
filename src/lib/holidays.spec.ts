import { describe, expect, it } from 'vitest';
import {
	HEADS_UP_DAYS,
	STATES,
	daysOff,
	headsUp,
	holidayName,
	isState,
	nextSchoolHoliday,
	parseSchoolHolidays,
	publicHolidays,
	rangeText,
	schoolHolidayOn,
	stateName
} from './holidays';
import { addDays } from '#lib/chores/schedule.js';

const dates = (list: { date: string }[]) => list.map((h) => h.date);

describe('Feiertage', () => {
	it('kennt die bundesweiten Feiertage', () => {
		// Ostern 2027: 28. März
		expect(publicHolidays(2027)).toEqual([
			{ date: '2027-01-01', name: 'Neujahr' },
			{ date: '2027-03-26', name: 'Karfreitag' },
			{ date: '2027-03-29', name: 'Ostermontag' },
			{ date: '2027-05-01', name: 'Tag der Arbeit' },
			{ date: '2027-05-06', name: 'Christi Himmelfahrt' },
			{ date: '2027-05-17', name: 'Pfingstmontag' },
			{ date: '2027-10-03', name: 'Tag der Deutschen Einheit' },
			{ date: '2027-12-25', name: '1. Weihnachtstag' },
			{ date: '2027-12-26', name: '2. Weihnachtstag' }
		]);
		expect(publicHolidays(2027, 'DE-XX')).toEqual(publicHolidays(2027));
	});

	it('ergänzt die Feiertage des Bundeslands', () => {
		const extra = (state: string) =>
			publicHolidays(2027, state)
				.filter((h) => !dates(publicHolidays(2027)).includes(h.date))
				.map((h) => `${h.date} ${h.name}`);
		expect(extra('DE-BY')).toEqual([
			'2027-01-06 Heilige Drei Könige',
			'2027-05-27 Fronleichnam',
			'2027-11-01 Allerheiligen'
		]);
		expect(extra('DE-NW')).toEqual(['2027-05-27 Fronleichnam', '2027-11-01 Allerheiligen']);
		expect(extra('DE-BE')).toEqual(['2027-03-08 Frauentag']);
		expect(extra('DE-MV')).toEqual(['2027-03-08 Frauentag', '2027-10-31 Reformationstag']);
		expect(extra('DE-SL')).toEqual([
			'2027-05-27 Fronleichnam',
			'2027-08-15 Mariä Himmelfahrt',
			'2027-11-01 Allerheiligen'
		]);
		expect(extra('DE-TH')).toEqual(['2027-09-20 Weltkindertag', '2027-10-31 Reformationstag']);
		// Buß- und Bettag: Mittwoch vor dem 23. November
		expect(extra('DE-SN')).toEqual(['2027-10-31 Reformationstag', '2027-11-17 Buß- und Bettag']);
		expect(holidayName('2026-11-18', 'DE-SN')).toBe('Buß- und Bettag');
		expect(holidayName('2028-11-22', 'DE-SN')).toBe('Buß- und Bettag');
		expect(extra('DE-HE')).toEqual(['2027-05-27 Fronleichnam']);
		expect(extra('DE-HH')).toEqual(['2027-10-31 Reformationstag']);
		expect(extra('DE-ST')).toEqual([
			'2027-01-06 Heilige Drei Könige',
			'2027-10-31 Reformationstag'
		]);
	});

	it('findet den Namen eines Feiertags', () => {
		expect(holidayName('2027-03-26')).toBe('Karfreitag');
		expect(holidayName('2027-11-01')).toBe(null);
		expect(holidayName('2027-11-01', 'DE-BW')).toBe('Allerheiligen');
		expect(holidayName('2027-11-02', 'DE-BW')).toBe(null);
	});

	it('kennt die Bundesländer', () => {
		expect(STATES).toHaveLength(16);
		expect(isState('DE-NW')).toBe(true);
		expect(isState('NW')).toBe(false);
		expect(isState(null)).toBe(false);
		expect(stateName('DE-HB')).toBe('Bremen');
		expect(stateName(null)).toBe(null);
	});
});

describe('Schulferien', () => {
	const api = [
		{
			startDate: '2027-03-22',
			endDate: '2027-04-03',
			name: [
				{ language: 'EN', text: 'Easter holidays' },
				{ language: 'DE', text: 'Osterferien' }
			]
		},
		{
			startDate: '2026-12-23',
			endDate: '2027-01-06',
			name: [{ language: 'DE', text: ' Weihnachtsferien ' }]
		},
		// doppelt
		{
			startDate: '2026-12-23',
			endDate: '2027-01-06',
			name: [{ language: 'DE', text: 'Weihnachtsferien' }]
		},
		{ startDate: '2027-05-18', endDate: '2027-05-18', name: [{ language: 'EN', text: 'Whitsun' }] },
		// kaputt
		{ startDate: '2027-07-01', endDate: '2027-06-01', name: [{ language: 'DE', text: 'Falsch' }] },
		{ startDate: '1.7.2027', endDate: '2027-08-01', name: [{ language: 'DE', text: 'Falsch' }] },
		{ startDate: '2027-07-01', name: [{ language: 'DE', text: 'Falsch' }] },
		{ startDate: '2027-07-01', endDate: '2027-08-01', name: [] },
		{ startDate: '2027-07-01', endDate: '2027-08-01', name: [{ language: 'DE', text: 3 }] },
		{ startDate: '2027-07-01', endDate: '2027-08-01', name: [{ language: 'DE', text: '  ' }] },
		null,
		'x'
	];

	it('liest die Antwort von OpenHolidays', () => {
		expect(parseSchoolHolidays(api)).toEqual([
			{ name: 'Weihnachtsferien', start: '2026-12-23', end: '2027-01-06' },
			{ name: 'Osterferien', start: '2027-03-22', end: '2027-04-03' },
			{ name: 'Whitsun', start: '2027-05-18', end: '2027-05-18' }
		]);
		expect(() => parseSchoolHolidays({})).toThrow();
		expect(parseSchoolHolidays([])).toEqual([]);
		expect(
			parseSchoolHolidays([
				{
					startDate: '2027-07-01',
					endDate: '2027-07-01',
					name: [{ language: 'DE', text: 'x'.repeat(80) }]
				}
			])[0].name
		).toHaveLength(60);
	});

	const list = parseSchoolHolidays(api);

	it('weiß, ob Ferien sind und welche als Nächstes kommen', () => {
		expect(schoolHolidayOn('2026-12-22', list)).toBe(null);
		expect(schoolHolidayOn('2026-12-23', list)?.name).toBe('Weihnachtsferien');
		expect(schoolHolidayOn('2027-01-06', list)?.name).toBe('Weihnachtsferien');
		expect(schoolHolidayOn('2027-01-07', list)).toBe(null);
		expect(nextSchoolHoliday('2026-12-22', list)?.name).toBe('Weihnachtsferien');
		expect(nextSchoolHoliday('2026-12-23', list)?.name).toBe('Osterferien');
		expect(nextSchoolHoliday('2027-06-01', list)).toBe(null);
	});

	it('zeigt Feier- und Ferientage für den Kalender', () => {
		const map = daysOff(['2026-12-22', '2026-12-25', '2027-01-06', '2027-01-07'], 'DE-BW', list);
		expect([...map.keys()]).toEqual(['2026-12-25', '2027-01-06']);
		expect(map.get('2026-12-25')).toEqual([
			{ kind: 'public', name: '1. Weihnachtstag' },
			{ kind: 'school', name: 'Weihnachtsferien', end: '2027-01-06' }
		]);
		expect(map.get('2027-01-06')?.[0]).toEqual({ kind: 'public', name: 'Heilige Drei Könige' });
	});

	it('warnt die Eltern sechs Wochen vorher', () => {
		expect(HEADS_UP_DAYS).toBe(42);
		expect(headsUp(addDays('2027-03-22', -42), list)).toEqual({
			holiday: list[1],
			title: '🏖️ Osterferien in 6 Wochen',
			body: '22.3.–3.4. – Betreuung und Urlaub schon geplant?'
		});
		expect(headsUp(addDays('2027-03-22', -41), list)).toBe(null);
		expect(headsUp(addDays('2027-03-22', -43), list)).toBe(null);
		expect(rangeText({ start: '2027-05-18', end: '2027-05-18' })).toBe('18.5.');
	});
});
