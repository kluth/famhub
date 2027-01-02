import { describe, expect, it } from 'vitest';
import { occurrenceIndex, occursOn, periodKey, describeSchedule, weeksStart } from './schedule';
import {
	STORM_KMH,
	badOutdoor,
	bestDay,
	choreWindow,
	describeWindow,
	isStormy,
	weatherTip,
	type OutdoorDay
} from './window';

// 2027-01-04 ist ein Montag
const twoWeeks = {
	recurrence: 'weeks' as const,
	weekdays: [],
	everyWeeks: 2,
	anchor: '2027-01-04'
};

describe('Alle N Wochen – irgendwann in der Woche', () => {
	it('Zeitraum beginnt montags alle zwei Wochen', () => {
		expect(weeksStart(twoWeeks, '2027-01-04')).toBe('2027-01-04');
		expect(weeksStart(twoWeeks, '2027-01-10')).toBe('2027-01-04');
		expect(weeksStart(twoWeeks, '2027-01-17')).toBe('2027-01-04');
		expect(weeksStart(twoWeeks, '2027-01-18')).toBe('2027-01-18');
		expect(periodKey(twoWeeks, '2027-01-12')).toBe('V2027-01-04');
		expect(periodKey(twoWeeks, '2027-01-19')).toBe('V2027-01-18');
		expect(occurrenceIndex(twoWeeks, '2027-01-17')).toBe(occurrenceIndex(twoWeeks, '2027-01-04'));
		expect(occurrenceIndex(twoWeeks, '2027-01-18')).toBe(
			occurrenceIndex(twoWeeks, '2027-01-04') + 1
		);
		// Der Starttag zählt mit seiner ganzen Woche
		expect(occursOn({ ...twoWeeks, anchor: '2027-01-07' }, '2027-01-04')).toBe(true);
		expect(occursOn({ ...twoWeeks, anchor: '2027-01-07' }, '2027-01-03')).toBe(false);
		expect(describeSchedule(twoWeeks)).toBe('Alle 2 Wochen, irgendwann in der Woche');
		expect(describeSchedule({ ...twoWeeks, everyWeeks: 1 })).toBe('Einmal pro Woche');
	});

	it('fällig in der ersten Woche, danach überfällig bis zum nächsten Zeitraum', () => {
		expect(choreWindow(twoWeeks, '2027-01-06')).toEqual({
			end: '2027-01-10',
			until: '2027-01-17',
			daysLeft: 5,
			overdue: false
		});
		expect(choreWindow(twoWeeks, '2027-01-10')?.daysLeft).toBe(1);
		expect(choreWindow(twoWeeks, '2027-01-12')).toEqual({
			end: '2027-01-10',
			until: '2027-01-17',
			daysLeft: 0,
			overdue: true
		});
		expect(choreWindow({ ...twoWeeks, until: '2027-01-08' }, '2027-01-05')).toMatchObject({
			end: '2027-01-08',
			until: '2027-01-08'
		});
	});

	it('andere Rhythmen mit Spielraum', () => {
		const base = { weekdays: [] };
		expect(choreWindow({ ...base, recurrence: 'weekly' }, '2027-01-06')).toMatchObject({
			end: '2027-01-10',
			daysLeft: 5
		});
		expect(
			choreWindow(
				{ ...base, recurrence: 'interval', everyDays: 10, anchor: '2027-01-01' },
				'2027-01-03'
			)
		).toMatchObject({ end: '2027-01-10', daysLeft: 8 });
		expect(
			choreWindow(
				{ ...base, recurrence: 'interval', everyDays: 1, anchor: '2027-01-01' },
				'2027-01-03'
			)
		).toBeNull();
		expect(
			choreWindow({ ...base, recurrence: 'monthly', anchor: '2027-02-01' }, '2027-02-10')
		).toMatchObject({ end: '2027-02-28', daysLeft: 19 });
		expect(choreWindow({ ...base, recurrence: 'daily' }, '2027-01-03')).toBeNull();
		expect(choreWindow({ ...base, recurrence: 'once' }, '2027-01-03')).toBeNull();
	});

	it('beschreibt das Fenster', () => {
		const w = (end: string, daysLeft: number, overdue = false) => ({
			end,
			until: end,
			daysLeft,
			overdue
		});
		expect(describeWindow(w('2027-01-10', 5), '2027-01-06')).toBe('diese Woche · noch 5 Tage');
		expect(describeWindow(w('2027-01-10', 1), '2027-01-10')).toBe('heute letzter Tag');
		expect(describeWindow(w('2027-01-20', 15), '2027-01-06')).toBe('bis Mi., 20.1. · noch 15 Tage');
		expect(describeWindow(w('2027-01-10', 0, true), '2027-01-12')).toBe(
			'überfällig – war bis So., 10.1. dran'
		);
	});
});

describe('Wetter für draußen', () => {
	const day = (date: string, code: number, rain: number, wind: number | null = 10): OutdoorDay => ({
		date,
		code,
		precipitationProbability: rain,
		windMax: wind
	});
	const week = [
		day('2027-01-04', 63, 90, 75),
		day('2027-01-05', 61, 80),
		day('2027-01-06', 3, 30),
		day('2027-01-07', 1, 10),
		day('2027-01-08', 0, 10),
		day('2027-01-09', 3, 20, STORM_KMH)
	];

	it('Regen und Sturm', () => {
		expect(isStormy(day('x', 0, 0, STORM_KMH))).toBe(true);
		expect(isStormy(day('x', 0, 0, STORM_KMH - 1))).toBe(false);
		expect(isStormy(day('x', 0, 0, null))).toBe(false);
		expect(badOutdoor(day('x', 0, 0, STORM_KMH))).toBe(true);
		expect(badOutdoor(day('x', 61, 0))).toBe(true);
		expect(badOutdoor(day('x', 0, 0))).toBe(false);
	});

	it('bester Tag: trocken, ruhig, kleinste Regenwahrscheinlichkeit, der frühere bei Gleichstand', () => {
		expect(bestDay(week, '2027-01-04', '2027-01-10')?.date).toBe('2027-01-07');
		expect(bestDay(week, '2027-01-04', '2027-01-06')?.date).toBe('2027-01-06');
		expect(bestDay(week, '2027-01-04', '2027-01-05')).toBeNull();
		expect(bestDay([day('2027-01-06', 0, 0, null)], '2027-01-04', '2027-01-10')?.date).toBe(
			'2027-01-06'
		);
	});

	it('Tipp: heute Sturm – besser später, heute gut – danach schlecht', () => {
		const w = { end: '2027-01-10', until: '2027-01-17', daysLeft: 7, overdue: false };
		expect(weatherTip(week, w, '2027-01-04')).toEqual({
			text: 'Heute Sturm – besser am Donnerstag',
			later: true
		});
		expect(weatherTip(week, w, '2027-01-05')).toEqual({
			text: 'Heute Regen – besser am Donnerstag',
			later: true
		});
		expect(weatherTip(week, w, '2027-01-08')).toEqual({
			text: 'Heute passt das Wetter – danach Regen oder Sturm',
			later: false
		});
		expect(weatherTip(week.slice(0, 5), w, '2027-01-07')).toBeNull();
		expect(weatherTip(week, { ...w, end: '2027-01-06' }, '2027-01-04')).toEqual({
			text: 'Heute Sturm – besser am Mittwoch',
			later: true
		});
		// Überfällig: bis zum Ende des Zeitraums suchen
		expect(
			weatherTip(week, { ...w, end: '2027-01-03', overdue: true, daysLeft: 0 }, '2027-01-05')
		).toEqual({ text: 'Heute Regen – besser am Donnerstag', later: true });
		expect(weatherTip(week.slice(0, 2), { ...w, end: '2027-01-05' }, '2027-01-04')).toEqual({
			text: 'Heute Sturm gemeldet',
			later: true
		});
		expect(weatherTip([], w, '2027-01-04')).toBeNull();
	});
});
