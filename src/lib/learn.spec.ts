import { describe, expect, it } from 'vitest';
import { averages, gradeValue, isLearnKind } from './learn';

describe('Lernheft', () => {
	it('liest Schulnoten und Punkte', () => {
		expect(gradeValue('2')).toEqual({ scale: 'grade', value: 2 });
		expect(gradeValue('2-')).toEqual({ scale: 'grade', value: 2.25 });
		expect(gradeValue('1+')).toEqual({ scale: 'grade', value: 0.75 });
		expect(gradeValue(' 2,5 ')).toEqual({ scale: 'grade', value: 2.5 });
		expect(gradeValue('13 P')).toEqual({ scale: 'points', value: 13 });
		expect(gradeValue('11 Punkte')).toEqual({ scale: 'points', value: 11 });
		expect(gradeValue('16 Punkte')).toBeNull();
		expect(gradeValue('7')).toBeNull();
		expect(gradeValue('6-')).toBeNull();
		expect(gradeValue('sehr gut')).toBeNull();
		expect(gradeValue('')).toBeNull();
	});

	it('Schnitt je Fach und Skala', () => {
		expect(
			averages([
				{ subject: 'Mathe', grade: '2' },
				{ subject: 'mathe', grade: '3-' },
				{ subject: 'Deutsch', grade: '1' },
				{ subject: 'Deutsch', grade: null },
				{ subject: 'Bio', grade: 'gut' }
			])
		).toEqual([
			{ subject: 'Deutsch', scale: 'grade', count: 1, average: 1 },
			{ subject: 'Mathe', scale: 'grade', count: 2, average: 2.63 }
		]);
	});

	it('kennt die Arten', () => {
		expect(isLearnKind('grade')).toBe(true);
		expect(isLearnKind('note')).toBe(true);
		expect(isLearnKind('x')).toBe(false);
	});
});
