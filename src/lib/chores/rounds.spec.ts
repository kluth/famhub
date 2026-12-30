import { describe, expect, it } from 'vitest';
import { roundProgress, shownSlots } from './rounds';

const slot = (memberId: string | null, done = false, claimed = false) => ({
	memberId,
	done: done ? { id: 'x' } : null,
	claimed
});

describe('Runden anzeigen', () => {
	it('fasst offene Runden je Person zusammen, Erledigtes bleibt einzeln', () => {
		const shown = shownSlots([
			slot('ben', true),
			slot('ben'),
			slot('ben'),
			slot('lina'),
			slot(null),
			slot(null)
		]);
		expect(shown.map((s) => [s.memberId, !!s.done, s.open])).toEqual([
			['ben', true, 0],
			['ben', false, 2],
			['lina', false, 1],
			[null, false, 2]
		]);
	});

	it('genommene Pool-Runden stehen getrennt von den freien', () => {
		const shown = shownSlots([slot('ben', false, true), slot(null), slot(null)]);
		expect(shown.map((s) => [s.memberId, s.claimed, s.open])).toEqual([
			['ben', true, 1],
			[null, false, 2]
		]);
	});

	it('zählt den Fortschritt', () => {
		expect(roundProgress([slot('a', true), slot('a'), slot(null, true)])).toEqual({
			done: 2,
			total: 3
		});
		expect(roundProgress([])).toEqual({ done: 0, total: 0 });
	});
});
