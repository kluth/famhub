import { expect, it } from 'vitest';
import { byUrgency } from './urgency';

it('Dringendes steht vor allem anderen, auch vor Überfälligem', () => {
	const list = [
		{ id: 'a', window: null },
		{ id: 'b', window: { overdue: true, later: false } },
		{ id: 'c', window: null, urgent: true },
		{ id: 'd', window: { overdue: false, later: true }, urgent: true },
		{ id: 'e', window: null, urgent: false }
	];
	expect(byUrgency(list).map((x) => x.id)).toEqual(['c', 'd', 'b', 'a', 'e']);
});
