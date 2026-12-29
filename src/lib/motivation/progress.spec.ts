import { describe, expect, it } from 'vitest';
import {
	motivationTrend,
	nextBadge,
	pollOptions,
	reachedBadges,
	streakWithJokers,
	trendText,
	type DayStatus
} from './progress';

const run = (s: string) =>
	[...s].map((c) => (c === 'x' ? 'done' : c === '-' ? 'missed' : 'free')) as DayStatus[];

describe('Serie mit Joker', () => {
	it('zählt geschaffte Tage, freie Tage unterbrechen nicht', () => {
		expect(streakWithJokers(run('xx.xx')).streak).toBe(4);
	});
	it('ohne Joker beginnt die Serie nach einem verpassten Tag von vorn', () => {
		expect(streakWithJokers(run('xxx-xx'))).toMatchObject({ streak: 2, jokers: 0 });
	});
	it('nach sieben Tagen gibt es einen Joker, der einen verpassten Tag rettet', () => {
		const r = streakWithJokers(run('xxxxxxx-xx'));
		expect(r).toMatchObject({ streak: 9, jokers: 0 });
		expect(r.used).toEqual([7]);
	});
	it('höchstens zwei Joker auf Vorrat', () => {
		expect(streakWithJokers(run('x'.repeat(28))).jokers).toBe(2);
	});
	it('heute noch nicht geschafft ist kein verpasster Tag', () => {
		expect(streakWithJokers(run('xxx-')).streak).toBe(3);
	});
});

describe('Abzeichen', () => {
	it('Punkte- und Serien-Abzeichen', () => {
		expect(reachedBadges(60, 8)).toEqual(['p25', 'p50', 's3', 's7']);
		expect(reachedBadges(0, 0)).toEqual([]);
		expect(nextBadge(60)).toMatchObject({ key: 'p100', left: 40 });
		expect(nextBadge(5000)).toBeNull();
	});
});

describe('Motivationstrend', () => {
	it('erkennt deutlich weniger und deutlich mehr', () => {
		expect(motivationTrend(4, [10, 12, 14])).toMatchObject({ direction: 'down', average: 12 });
		expect(motivationTrend(20, [10, 12, 14])).toMatchObject({ direction: 'up' });
		expect(motivationTrend(11, [10, 12, 14])).toMatchObject({ direction: 'same' });
	});
	it('zu wenig Grundlage: kein Trend', () => {
		expect(motivationTrend(0, [1, 2])).toBeNull();
		expect(motivationTrend(3, [])).toBeNull();
	});
	it('Text für die Eltern', () => {
		expect(trendText('Lina', 4, motivationTrend(4, [10, 12, 14]))).toContain(
			'Lina hat diese Woche deutlich weniger geschafft (4 statt sonst etwa 12)'
		);
		expect(trendText('Lina', 11, motivationTrend(11, [10, 12, 14]))).toBeNull();
	});
});

describe('Abstimmung aus einem Vorschlag', () => {
	it('Antworten aus Zeilen, Kommas oder „oder“', () => {
		expect(pollOptions('Pizza\nNudeln', 'Essen am Freitag')).toEqual(['Pizza', 'Nudeln']);
		expect(pollOptions(null, 'Ausflug: Zoo oder Schwimmbad?')).toEqual(['Zoo', 'Schwimmbad']);
		expect(pollOptions('A, B, A', 'x')).toEqual(['A', 'B']);
	});
});
