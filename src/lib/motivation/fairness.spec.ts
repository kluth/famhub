import { describe, expect, it } from 'vitest';
import {
	goalProgress,
	limitText,
	needsReview,
	partialPoints,
	rewardBlocked,
	scaledPoints
} from './fairness';

const free = { perDay: null, perWeek: null, fromTime: null, toTime: null, bedLock: null };
const ctx = { now: '16:00', bedtime: '19:30', usedToday: 0, usedWeek: 0 };

describe('Nachweis', () => {
	it('Eltern-Daumen immer, Stichprobe nur manchmal, Eltern nie', () => {
		expect(needsReview({ proof: 'parent', spotCheck: 0 }, false)).toBe(true);
		expect(needsReview({ proof: 'parent', spotCheck: 0 }, true)).toBe(false);
		expect(needsReview({ proof: 'none', spotCheck: 0 }, false, () => 0)).toBe(false);
		expect(needsReview({ proof: 'none', spotCheck: 20 }, false, () => 0.1)).toBe(true);
		expect(needsReview({ proof: 'photo', spotCheck: 20 }, false, () => 0.5)).toBe(false);
		// Höchstens 50 %
		expect(needsReview({ proof: 'none', spotCheck: 100 }, false, () => 0.6)).toBe(false);
	});

	it('Teilpunkte bleiben zwischen 0 und voll', () => {
		expect(partialPoints(10, 4)).toBe(4);
		expect(partialPoints(10, 15)).toBe(10);
		expect(partialPoints(10, -3)).toBe(0);
		expect(partialPoints(10, Number.NaN)).toBe(10);
	});
});

describe('Fairness', () => {
	it('rechnet den Faktor in ganze Punkte um', () => {
		expect(scaledPoints(5, 100)).toBe(5);
		expect(scaledPoints(5, 150)).toBe(8);
		expect(scaledPoints(1, 50)).toBe(1);
		expect(scaledPoints(10, 1000)).toBe(30);
		expect(scaledPoints(0, 200)).toBe(0);
	});

	it('Wochenziel', () => {
		expect(goalProgress(30, 60)).toEqual({ percent: 50, left: 30, reached: false });
		expect(goalProgress(70, 60)).toEqual({ percent: 100, left: 0, reached: true });
		expect(goalProgress(10, null)).toBeNull();
	});
});

describe('Belohnungs-Grenzen', () => {
	it('ohne Grenzen geht alles', () => {
		expect(rewardBlocked(free, ctx)).toBeNull();
		expect(limitText(free)).toBe('');
	});
	it('je Tag und je Woche', () => {
		expect(rewardBlocked({ ...free, perDay: 1 }, { ...ctx, usedToday: 1 })).toContain('morgen');
		expect(rewardBlocked({ ...free, perWeek: 3 }, { ...ctx, usedWeek: 3 })).toContain('Montag');
		expect(rewardBlocked({ ...free, perWeek: 3 }, { ...ctx, usedWeek: 2 })).toBeNull();
	});
	it('Zeitfenster, auch über Mitternacht', () => {
		const window = { ...free, fromTime: '15:00', toTime: '18:00' };
		expect(rewardBlocked(window, ctx)).toBeNull();
		expect(rewardBlocked(window, { ...ctx, now: '18:00' })).toContain('15:00 und 18:00');
		const night = { ...free, fromTime: '22:00', toTime: '02:00' };
		expect(rewardBlocked(night, { ...ctx, now: '23:30' })).toBeNull();
		expect(rewardBlocked(night, { ...ctx, now: '12:00' })).not.toBeNull();
	});
	it('Sperrzeit vor dem Schlafen bis früh am Morgen', () => {
		const lock = { ...free, bedLock: 60 };
		expect(rewardBlocked(lock, { ...ctx, now: '18:15' })).toBeNull();
		expect(rewardBlocked(lock, { ...ctx, now: '18:30' })).toContain('vor dem Schlafen');
		expect(rewardBlocked(lock, { ...ctx, now: '21:00' })).not.toBeNull();
		expect(rewardBlocked(lock, { ...ctx, now: '03:00' })).not.toBeNull();
		expect(rewardBlocked(lock, { ...ctx, now: '07:00' })).toBeNull();
		expect(rewardBlocked(lock, { ...ctx, bedtime: null, now: '22:00' })).toBeNull();
		expect(limitText({ ...lock, perDay: 1 })).toBe('1× am Tag · nicht 60 Min. vor dem Schlafen');
	});
});
