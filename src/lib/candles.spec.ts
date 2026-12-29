import { describe, expect, it } from 'vitest';
import { CANDLE_AWAY_MS, candleNag, candleText, type CandleState } from './candles.js';

const MIN = 60_000;
const base = (o: Partial<CandleState>): CandleState => ({
	since: 0,
	lastSeen: null,
	lastNag: null,
	now: 0,
	localMinutes: 18 * 60,
	lastNagLocalToday: null,
	...o
});

describe('Kerzen-Wächter', () => {
	it('fragt nach 10 Minuten ohne jemanden', () => {
		expect(candleNag(base({ now: 9 * MIN }))).toBeNull();
		expect(candleNag(base({ now: CANDLE_AWAY_MS }))).toBe('away');
		expect(candleNag(base({ now: 15 * MIN, lastSeen: 8 * MIN }))).toBeNull();
		expect(candleNag(base({ now: 19 * MIN, lastSeen: 8 * MIN }))).toBe('away');
	});
	it('nicht öfter als alle 30 Minuten', () => {
		expect(candleNag(base({ now: 40 * MIN, lastNag: 20 * MIN }))).toBeNull();
		expect(candleNag(base({ now: 50 * MIN, lastNag: 20 * MIN }))).toBe('away');
	});
	it('abends um halb zehn einmal, auch wenn jemand da ist', () => {
		const late = { localMinutes: 21 * 60 + 30, lastSeen: 1 * MIN, now: 2 * MIN };
		expect(candleNag(base(late))).toBe('late');
		expect(candleNag(base({ ...late, lastNag: 0, lastNagLocalToday: 21 * 60 + 30 }))).toBeNull();
		expect(candleNag(base({ ...late, lastNag: 0, lastNagLocalToday: 20 * 60 }))).toBe('late');
		expect(candleNag(base({ ...late, localMinutes: 21 * 60 + 29 }))).toBeNull();
	});
	it('nach 6 Stunden aus', () => {
		expect(candleNag(base({ now: 6 * 60 * MIN, lastSeen: 6 * 60 * MIN }))).toBe('expired');
		expect(candleText('expired')).toContain('6 Stunden');
		expect(candleText('late')).toContain('halb zehn');
		expect(candleText('away')).toContain('10 Minuten');
	});
});
