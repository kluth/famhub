import { describe, expect, it } from 'vitest';
import {
	addDays,
	assigneesFor,
	canDo,
	describeAssignment,
	describeMonths,
	describeRounds,
	describeSchedule,
	describeTiming,
	isoWeekday,
	MAX_ROUNDS,
	nextRound,
	occursOn,
	periodKey,
	roundOf,
	roundSlot,
	roundsFor,
	slotFor,
	weekStart,
	type ChoreRule
} from './schedule';

const rule = (r: Partial<ChoreRule>): ChoreRule => ({
	recurrence: 'daily',
	weekdays: [],
	assignment: 'each',
	assigneeIds: ['a', 'b', 'c'],
	...r
});

describe('Kalenderhilfen', () => {
	it('kennt Wochentage', () => {
		expect(isoWeekday('2026-12-21')).toBe(1); // Montag
		expect(isoWeekday('2026-12-20')).toBe(7); // Sonntag
		expect(isoWeekday('1970-01-01')).toBe(4);
		expect(isoWeekday('1969-12-29')).toBe(1);
	});

	it('findet den Wochenanfang', () => {
		expect(weekStart('2026-12-20')).toBe('2026-12-14');
		expect(weekStart('2026-12-21')).toBe('2026-12-21');
		expect(weekStart('2027-01-01')).toBe('2026-12-28');
	});

	it('rechnet über Monats- und Jahresgrenzen', () => {
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
		expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
	});
});

describe('Fälligkeit', () => {
	it('Wochentage', () => {
		const r = rule({ recurrence: 'weekdays', weekdays: [1, 3, 5] });
		expect(occursOn(r, '2026-12-21')).toBe(true);
		expect(occursOn(r, '2026-12-22')).toBe(false);
		expect(occursOn(rule({ recurrence: 'weekly' }), '2026-12-22')).toBe(true);
	});

	it('Zeiträume', () => {
		expect(periodKey(rule({ recurrence: 'daily' }), '2026-12-20')).toBe('2026-12-20');
		expect(periodKey(rule({ recurrence: 'weekly' }), '2026-12-20')).toBe('W2026-12-14');
		expect(periodKey(rule({ recurrence: 'weekly' }), '2026-12-16')).toBe('W2026-12-14');
		expect(periodKey(rule({ recurrence: 'once' }), '2026-12-16')).toBe('once');
	});

	it('Beschreibung', () => {
		expect(describeSchedule({ recurrence: 'weekdays', weekdays: [5, 1, 2, 3, 4] })).toBe('Mo–Fr');
		expect(describeSchedule({ recurrence: 'weekdays', weekdays: [7, 6] })).toBe('Am Wochenende');
		expect(describeSchedule({ recurrence: 'weekdays', weekdays: [3, 1] })).toBe('Mo, Mi');
	});
});

describe('Zuständigkeit', () => {
	it('jeder für sich', () => {
		const r = rule({ assignment: 'each' });
		expect(assigneesFor(r, '2026-12-20')).toEqual(['a', 'b', 'c']);
		expect(slotFor(r, 'b')).toBe('b');
	});

	it('reihum täglich: jeden Tag der Nächste', () => {
		const r = rule({ assignment: 'rotating' });
		const days = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'].map(
			(d) => assigneesFor(r, d)[0]
		);
		expect(new Set(days.slice(0, 3)).size).toBe(3);
		expect(days[3]).toBe(days[0]);
		expect(slotFor(r, 'a')).toBe('all');
	});

	it('reihum an Wochentagen rotiert pro Termin, auch über die Woche hinweg', () => {
		const r = rule({ assignment: 'rotating', recurrence: 'weekdays', weekdays: [2, 5] });
		// Di, Fr, Di, Fr
		const seq = ['2026-12-22', '2026-12-25', '2026-12-29', '2027-01-01'].map(
			(d) => assigneesFor(r, d)[0]
		);
		expect(seq[0]).not.toBe(seq[1]);
		expect(seq[1]).not.toBe(seq[2]);
		expect(seq[2]).not.toBe(seq[3]);
	});

	it('reihum wöchentlich: die ganze Woche dieselbe Person', () => {
		const r = rule({ assignment: 'rotating', recurrence: 'weekly' });
		expect(assigneesFor(r, '2026-12-14')).toEqual(assigneesFor(r, '2026-12-20'));
		expect(assigneesFor(r, '2026-12-20')).not.toEqual(assigneesFor(r, '2026-12-21'));
	});

	it('wer darf abhaken', () => {
		const anyoneAll = rule({ assignment: 'anyone', assigneeIds: [] });
		expect(canDo(anyoneAll, '2026-12-20', 'x')).toBe(true);
		// Für alle frei heißt: auch wer nicht ausgewählt ist (Papa), darf abhaken
		const anyoneKids = rule({ assignment: 'anyone', assigneeIds: ['a', 'b'] });
		expect(canDo(anyoneKids, '2026-12-20', 'papa')).toBe(true);
		const rot = rule({ assignment: 'rotating' });
		const today = assigneesFor(rot, '2026-12-20')[0];
		expect(canDo(rot, '2026-12-20', today)).toBe(true);
		expect(
			canDo(
				rot,
				'2026-12-20',
				['a', 'b', 'c'].find((m) => m !== today)!
			)
		).toBe(false);
		const sat = rule({ recurrence: 'weekdays', weekdays: [6] });
		expect(canDo(sat, '2026-12-20', 'a')).toBe(false);
	});
});

describe('Rhythmus, Saison und Zeitraum (P15)', () => {
	const base = { weekdays: [], assignment: 'rotating' as const, assigneeIds: ['a', 'b'] };

	it('alle 14 Tage: ein Fenster ab dem Starttag, reihum', () => {
		const rule = { ...base, recurrence: 'interval' as const, everyDays: 14, anchor: '2027-03-01' };
		expect(occursOn(rule, '2027-02-28')).toBe(false);
		expect(occursOn(rule, '2027-03-01')).toBe(true);
		expect(periodKey(rule, '2027-03-01')).toBe('I2027-03-01');
		expect(periodKey(rule, '2027-03-14')).toBe('I2027-03-01');
		expect(periodKey(rule, '2027-03-15')).toBe('I2027-03-15');
		expect(assigneesFor(rule, '2027-03-05')).not.toEqual(assigneesFor(rule, '2027-03-20'));
		expect(describeSchedule(rule)).toBe('Alle 14 Tage');
	});

	it('monatlich ab einem Tag, auch in kurzen Monaten', () => {
		const rule = { ...base, recurrence: 'monthly' as const, anchor: '2027-01-31' };
		expect(occursOn(rule, '2027-02-27')).toBe(false);
		expect(occursOn(rule, '2027-02-28')).toBe(true);
		expect(occursOn(rule, '2027-03-30')).toBe(false);
		expect(periodKey(rule, '2027-03-31')).toBe('M2027-03');
		expect(describeSchedule(rule)).toBe('Monatlich ab dem 31.');
	});

	it('jährlich: 30 Tage Zeit, auch über den Jahreswechsel', () => {
		const rule = { ...base, recurrence: 'yearly' as const, anchor: '2026-12-20' };
		expect(occursOn(rule, '2027-12-19')).toBe(false);
		expect(occursOn(rule, '2027-12-20')).toBe(true);
		expect(periodKey(rule, '2028-01-10')).toBe('Y2027-12-20');
		expect(occursOn(rule, '2028-01-19')).toBe(false);
		expect(describeSchedule(rule)).toBe('Jährlich ab 20.12.');
	});

	it('nur in bestimmten Monaten und bis zu einem Datum', () => {
		const rule = {
			...base,
			recurrence: 'weekly' as const,
			months: [3, 4, 5, 6, 7, 8, 9, 10],
			until: '2027-09-30',
			skipRain: true
		};
		expect(occursOn(rule, '2027-02-15')).toBe(false);
		expect(occursOn(rule, '2027-05-15')).toBe(true);
		expect(occursOn(rule, '2027-10-01')).toBe(false);
		expect(describeTiming(rule)).toBe(
			'Einmal pro Woche · nur Mär–Okt · bis 30.9. · nicht bei Regen'
		);
		expect(describeMonths([12, 1])).toBe('Jan, Dez');
	});
});

describe('Aufgaben-Pool und Runden', () => {
	it('Pool: niemand eingeteilt, jeder darf', () => {
		const pool = rule({ assignment: 'pool', assigneeIds: ['a'] });
		expect(assigneesFor(pool, '2026-12-30')).toEqual([]);
		expect(canDo(pool, '2026-12-30', 'z')).toBe(true);
		expect(slotFor(pool, 'z')).toBe('all');
		expect(describeAssignment('pool')).toBe('Aufgaben-Pool');
		// … aber nur, wenn die Aufgabe heute dran ist
		expect(canDo({ ...pool, recurrence: 'weekdays', weekdays: [1] }, '2026-12-30', 'z')).toBe(
			false
		);
	});

	it('Runden: fest oder je Personen, immer 1 bis MAX', () => {
		expect(roundsFor({ rounds: 3 }, 4)).toBe(3);
		expect(roundsFor({ rounds: 0 }, 4)).toBe(1);
		expect(roundsFor({ rounds: 99 }, 4)).toBe(MAX_ROUNDS);
		expect(roundsFor({ rounds: 2.7 }, 4)).toBe(2);
		expect(roundsFor({ rounds: 1, roundsPer: 2 }, 5)).toBe(3);
		expect(roundsFor({ rounds: 1, roundsPer: 2 }, 4)).toBe(2);
		expect(roundsFor({ rounds: 1, roundsPer: 3 }, 1)).toBe(1);
		// Alle verreist: trotzdem eine Runde, nie null
		expect(roundsFor({ rounds: 1, roundsPer: 2 }, 0)).toBe(1);
		expect(roundsFor({ rounds: 1, roundsPer: 1 }, 40)).toBe(MAX_ROUNDS);
		expect(roundsFor({ rounds: 5, roundsPer: null }, 9)).toBe(5);
	});

	it('Slots der Runden bleiben zu alten Erledigungen passend', () => {
		expect(roundSlot('all', 1)).toBe('all');
		expect(roundSlot('all', 0)).toBe('all');
		expect(roundSlot('ben', 2)).toBe('ben#2');
		expect(roundOf('ben#2')).toBe(2);
		expect(roundOf('all#12')).toBe(12);
		expect(roundOf('all')).toBe(1);
		expect(nextRound('all', 3, [])).toBe(1);
		expect(nextRound('all', 3, ['all', 'all#3'])).toBe(2);
		expect(nextRound('all', 2, ['all', 'all#2'])).toBeNull();
		expect(nextRound('ben', 2, ['all', 'all#2', 'ben'])).toBe(2);
		expect(nextRound('all', 0, [])).toBeNull();
	});

	it('beschreibt die Runden', () => {
		expect(describeRounds({ rounds: 1, recurrence: 'daily' })).toBe('');
		expect(describeRounds({ rounds: 3, recurrence: 'daily' })).toBe('3× pro Tag');
		expect(describeRounds({ rounds: 3, recurrence: 'weekdays' })).toBe('3× pro Tag');
		expect(describeRounds({ rounds: 2, recurrence: 'weekly' })).toBe('2× pro Woche');
		expect(describeRounds({ rounds: 2, recurrence: 'monthly' })).toBe('2× pro Monat');
		expect(describeRounds({ rounds: 2, recurrence: 'yearly' })).toBe('2× im Jahr');
		expect(describeRounds({ rounds: 2, recurrence: 'interval' })).toBe('2× je Mal');
		expect(describeRounds({ rounds: 6, recurrence: 'once' })).toBe('6×');
		expect(describeRounds({ rounds: 1, roundsPer: 2, recurrence: 'daily' })).toBe(
			'1× je 2 Personen pro Tag'
		);
		expect(describeRounds({ rounds: 1, roundsPer: 1, recurrence: 'once' })).toBe('1× je Person');
	});
});
