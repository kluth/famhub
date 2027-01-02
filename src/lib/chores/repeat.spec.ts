import { describe, expect, it } from 'vitest';
import { MAX_REPEATS, extraRound, pointsWithCap, repeatLabel, slotOf } from './repeat';

describe('Mehrfach abhaken', () => {
	it('zählt über das Ziel hinaus weiter, je Person getrennt', () => {
		expect(extraRound('all', 1, ['all'])).toBe(2);
		expect(extraRound('all', 2, ['all', 'all#2', 'all#3'])).toBe(4);
		// Lücken (zurückgenommen) werden nicht gefüllt, fremde Slots zählen nicht
		expect(extraRound('m1', 1, ['m1', 'm1#3', 'm2#9'])).toBe(4);
		// Noch nicht am Ziel: trotzdem nach dem Ziel (die Runden davor vergibt nextRound)
		expect(extraRound('all', 3, [])).toBe(4);
		expect(extraRound('all', 1, [`all#${MAX_REPEATS}`])).toBeNull();
		expect(extraRound('all', 1, [`all#${MAX_REPEATS - 1}`])).toBe(MAX_REPEATS);
	});

	it('Slots, Punkte-Obergrenze und Beschriftung', () => {
		expect(slotOf('all', 'all')).toBe(true);
		expect(slotOf('all', 'all#7')).toBe(true);
		expect(slotOf('m1', 'm10')).toBe(false);
		expect(slotOf('m1', 'm10#2')).toBe(false);
		expect(pointsWithCap(5, 0, null)).toBe(5);
		expect(pointsWithCap(5, 2, 3)).toBe(5);
		expect(pointsWithCap(5, 3, 3)).toBe(0);
		expect(pointsWithCap(5, 0, 0)).toBe(0);
		expect(repeatLabel(1)).toBe('');
		expect(repeatLabel(5)).toBe('5×');
	});
});
