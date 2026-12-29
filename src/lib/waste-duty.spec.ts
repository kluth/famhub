import { describe, expect, it } from 'vitest';
import { dutySentence, type Duty } from './waste-duty.js';

const d = (o: Partial<Duty>): Duty => ({
	type: 'rest',
	memberId: null,
	name: null,
	turnId: null,
	absent: null,
	...o
});

describe('Müll-Zuständigkeit', () => {
	it('Satz für Mitteilung und Sprache', () => {
		expect(dutySentence([])).toBeNull();
		expect(dutySentence([d({ name: 'Leo', memberId: 'a' })])).toBe('Leo bringt raus.');
		expect(
			dutySentence([
				d({ name: 'Leo' }),
				d({ type: 'bio', name: 'Leo' }),
				d({ type: 'paper', name: 'Ida' })
			])
		).toBe('Leo und Ida bringen raus.');
		expect(dutySentence([d({ absent: 'Papa' })])).toBe('Papa ist nicht da – wer springt ein?');
	});
});
