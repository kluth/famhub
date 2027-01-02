import { describe, expect, it } from 'vitest';
import { matchCommand } from './commands';
import { tokenize } from './text';

describe('Sprache: wie oft erledigt', () => {
	const opts = { today: '2027-01-02', members: [{ id: 'm', name: 'Mama', alias: null }] };
	const m = (t: string) => matchCommand(tokenize(t), opts);

	it('fragt nach dem Zähler, statt abzuhaken', () => {
		expect(m('Wie oft wurde heute die Waschmaschine angestellt?')?.id).toBe('chore.count');
		expect(m('Wie oft habe ich heute Wäsche gewaschen?')?.id).toBe('chore.count');
		expect(m('Wie oft hat Mama schon gesaugt?')?.id).toBe('chore.count');
	});
});
