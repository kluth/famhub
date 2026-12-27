import { describe, expect, it } from 'vitest';
import {
	advance,
	currentIndex,
	isTurnMode,
	pruneTurn,
	setTurn,
	turnSentence,
	whoseTurn
} from './turns.js';

const base = { memberIds: ['a', 'b', 'c'], idx: 0, mode: 'manual', changedOn: '2026-03-02' };

describe('Wer ist dran?', () => {
	it('kennt die Modi', () => {
		expect(isTurnMode('manual')).toBe(true);
		expect(isTurnMode('daily')).toBe(true);
		expect(isTurnMode('weekly')).toBe(false);
	});

	it('bleibt im Tipp-Modus bei derselben Person', () => {
		expect(currentIndex({ ...base, idx: 1 }, '2026-03-10')).toBe(1);
		expect(whoseTurn({ ...base, idx: 2 }, '2026-03-10')).toMatchObject({ current: 'c', next: 'a' });
	});

	it('rückt im Tages-Modus jeden Tag weiter', () => {
		const daily = { ...base, mode: 'daily' };
		expect(currentIndex(daily, '2026-03-02')).toBe(0);
		expect(currentIndex(daily, '2026-03-03')).toBe(1);
		expect(currentIndex(daily, '2026-03-05')).toBe(0);
		expect(currentIndex({ ...daily, idx: 2 }, '2026-03-03')).toBe(0);
		// Uhr zurückgestellt: nicht rückwärts
		expect(currentIndex(daily, '2026-03-01')).toBe(0);
	});

	it('hat ohne Personen niemanden', () => {
		const empty = { ...base, memberIds: [] };
		expect(currentIndex(empty, '2026-03-02')).toBe(-1);
		expect(whoseTurn(empty, '2026-03-02')).toBeNull();
		expect(advance(empty, '2026-03-02')).toEqual({ idx: 0, changedOn: '2026-03-02' });
	});

	it('reicht weiter und beginnt danach wieder vorn', () => {
		expect(advance(base, '2026-03-04')).toEqual({ idx: 1, changedOn: '2026-03-04' });
		expect(advance({ ...base, idx: 2 }, '2026-03-04')).toEqual({ idx: 0, changedOn: '2026-03-04' });
		// im Tages-Modus ab dem heutigen Stand
		expect(advance({ ...base, mode: 'daily' }, '2026-03-03')).toEqual({
			idx: 2,
			changedOn: '2026-03-03'
		});
		expect(whoseTurn({ ...base, memberIds: ['a'] }, '2026-03-02')).toMatchObject({
			current: 'a',
			next: 'a'
		});
	});

	it('setzt jemand Bestimmtes ein', () => {
		expect(setTurn(base, 'c', '2026-03-04')).toEqual({ idx: 2, changedOn: '2026-03-04' });
		expect(setTurn(base, 'a', '2026-03-04')).toEqual({ idx: 0, changedOn: '2026-03-04' });
		expect(setTurn(base, 'x', '2026-03-04')).toBeNull();
	});

	it('nimmt Ausgetretene heraus und lässt die aktuelle Person dran', () => {
		const turn = { ...base, idx: 2 };
		expect(pruneTurn(turn, new Set(['a', 'b', 'c']), '2026-03-04')).toBe(turn);
		expect(pruneTurn(turn, new Set(['a', 'c']), '2026-03-04')).toEqual({
			...turn,
			memberIds: ['a', 'c'],
			idx: 1,
			changedOn: '2026-03-04'
		});
		// die aktuelle Person ist weg → vorn beginnen
		expect(pruneTurn(turn, new Set(['a', 'b']), '2026-03-04')).toMatchObject({
			memberIds: ['a', 'b'],
			idx: 0
		});
		expect(pruneTurn(turn, new Set(), '2026-03-04')).toMatchObject({ memberIds: [], idx: 0 });
	});

	it('formuliert die Sprachantwort', () => {
		expect(turnSentence('Vorne sitzen', 'Emma', 'Paul')).toBe(
			'Bei „Vorne sitzen“ ist Emma dran, danach Paul.'
		);
		expect(turnSentence('Vorne sitzen', 'Emma', 'Emma')).toBe('Bei „Vorne sitzen“ ist Emma dran.');
		expect(turnSentence('Vorne sitzen', 'Emma', null)).toBe('Bei „Vorne sitzen“ ist Emma dran.');
	});

	it('überspringt, wer heute fehlt – die Reihenfolge bleibt', () => {
		const away = new Set(['a']);
		expect(whoseTurn(base, '2026-03-02', away)).toEqual({
			current: 'b',
			next: 'c',
			skipped: ['a']
		});
		expect(whoseTurn({ ...base, idx: 2 }, '2026-03-02', away)).toEqual({
			current: 'c',
			next: 'b',
			skipped: []
		});
		// Weiterreichen von b springt über das fehlende a hinweg zurück zu c, dann b
		expect(advance(base, '2026-03-02', away)).toEqual({ idx: 2, changedOn: '2026-03-02' });
		expect(advance({ ...base, idx: 2 }, '2026-03-02', away).idx).toBe(1);
		// Fehlen alle, bleibt es wie es ist
		expect(whoseTurn(base, '2026-03-02', new Set(['a', 'b', 'c']))?.current).toBe('a');
	});
});
