import { expect, it } from 'vitest';
import { byUrgency, urgency } from './urgency';

it('Überfälliges zuerst, wegen Wetter Verschobenes zuletzt, sonst Reihenfolge behalten', () => {
	const w = (overdue: boolean, later: boolean) => ({ overdue, later });
	expect(urgency(null)).toBe(1);
	expect(urgency(w(true, true))).toBe(0);
	expect(urgency(w(false, true))).toBe(2);
	expect(urgency(w(false, false))).toBe(1);
	const list = [
		{ id: 'a', window: w(false, true) },
		{ id: 'b', window: null },
		{ id: 'c', window: w(true, false) },
		{ id: 'd', window: w(false, false) }
	];
	expect(byUrgency(list).map((x) => x.id)).toEqual(['c', 'b', 'd', 'a']);
});
