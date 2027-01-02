import { describe, expect, it } from 'vitest';
import { dayProgress, isFinished, timesDone } from './repeat';

describe('Fertig und Fortschritt', () => {
	const d = { id: 'x' };
	it('fertig heißt: alle geplanten Runden – Extras zählen nur beim Mitzählen', () => {
		expect(isFinished([])).toBe(false);
		expect(isFinished([{ done: d }, { done: null }])).toBe(false);
		expect(isFinished([{ done: d }, { done: d, extra: true }])).toBe(true);
		// Eine Runde zurückgenommen, Extras stehen noch: nicht fertig
		expect(isFinished([{ done: null }, { done: d, extra: true }])).toBe(false);
		expect(timesDone([{ done: d }, { done: null }, { done: d, extra: true }])).toBe(2);
	});

	it('Tagesfortschritt in Prozent', () => {
		expect(dayProgress([])).toEqual({ finished: 0, total: 0, percent: 0 });
		expect(
			dayProgress([
				{ slots: [{ done: d }] },
				{ slots: [{ done: null }] },
				{ slots: [{ done: d }, { done: d, extra: true }] }
			])
		).toEqual({ finished: 2, total: 3, percent: 67 });
	});
});
