import { describe, expect, it } from 'vitest';
import { leftWords, matchTimers, sameTimer, timerQueryText } from './timers';

const now = 1_000_000;
const t = (id: string, label: string, min: number) => ({ id, label, endsAt: now + min * 60_000 });

describe('Benannte Timer (P10)', () => {
	it('findet Timer am Namen', () => {
		const list = [t('a', 'Kuchen backen', 30), t('b', 'Nudeln', 8), t('c', '', 2)];
		expect(matchTimers(list, 'kuchen').map((x) => x.id)).toEqual(['a']);
		expect(matchTimers(list, 'Nudel').map((x) => x.id)).toEqual(['b']);
		expect(matchTimers(list, null)).toHaveLength(3);
		expect(matchTimers(list, 'Pizza')).toEqual([]);
		expect(sameTimer('Kuchen!', 'kuchen')).toBe(true);
		expect(sameTimer('', '')).toBe(true);
		expect(sameTimer('Kuchen', 'Nudeln')).toBe(false);
	});
	it('sagt die Restzeit', () => {
		expect(leftWords(30_500)).toBe('31 Sekunden');
		expect(leftWords(12 * 60_000 + 20_000)).toBe('12 Minuten');
		expect(leftWords(95 * 60_000)).toBe('eine Stunde 35 Minuten');
		expect(leftWords(4 * 3_600_000)).toBe('4 Stunden');
		const list = [t('a', 'Kuchen', 30), t('b', 'Nudeln', 8)];
		expect(timerQueryText(list, 'Kuchen', now)).toBe('Kuchen: noch 30 Minuten.');
		expect(timerQueryText(list, null, now)).toBe(
			'Nudeln: noch 8 Minuten. Kuchen: noch 30 Minuten.'
		);
		expect(timerQueryText([t('c', '', 1)], null, now)).toBe('Noch eine Minute.');
		expect(timerQueryText([], null, now)).toBe('Gerade läuft kein Timer.');
		expect(timerQueryText(list, 'Pizza', now)).toBe(
			'Einen Timer „Pizza“ finde ich nicht. Es läuft: Kuchen, Nudeln.'
		);
		expect(timerQueryText([t('d', 'Ei', -1)], null, now)).toBe('Ei ist fertig!');
	});
});
