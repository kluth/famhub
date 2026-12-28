import { describe, expect, it } from 'vitest';
import { reportText } from './escort';

describe('Abendbericht (P16)', () => {
	it('fasst Aufgaben, Bringen/Abholen und Medizin zusammen', () => {
		expect(
			reportText({
				chores: [
					{ name: 'Lina', count: 3 },
					{ name: 'Ben', count: 0 }
				],
				escorts: [{ child: 'Ben', kind: 'pick', by: 'Oma' }],
				doses: { given: 1, due: 2 }
			})
		).toBe('Lina: 3 Aufgaben erledigt · Ben abgeholt von Oma · Medizin 1 von 2 gegeben');
		expect(reportText({ chores: [], escorts: [], doses: { given: 0, due: 0 } })).toBeNull();
	});
});
