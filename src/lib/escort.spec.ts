import { describe, expect, it } from 'vitest';
import {
	askNotice,
	escortDay,
	escortGaps,
	escortSentence,
	gapNotice,
	isEscortKind,
	resolveEscort,
	shortDay,
	takenNotice
} from './escort';

// 2026-12-21 ist ein Montag
const MON = '2026-12-21';
const TUE = '2026-12-22';
const plan = [
	{ memberId: 'lina', weekday: 1, kind: 'bring', escortId: 'papa', time: '07:30' },
	{ memberId: 'lina', weekday: 1, kind: 'pick', escortId: 'mama', time: '16:00' },
	{ memberId: 'tom', weekday: 1, kind: 'bring', escortId: 'mama', time: '' },
	{ memberId: 'lina', weekday: 2, kind: 'bring', escortId: 'mama', time: '07:30' }
];

describe('Bringen und Abholen', () => {
	it('nimmt den Wochenplan', () => {
		expect(resolveEscort(plan, [], 'lina', MON, 'bring')).toEqual({
			memberId: 'lina',
			kind: 'bring',
			day: MON,
			status: 'planned',
			escortId: 'papa',
			time: '07:30'
		});
		expect(resolveEscort(plan, [], 'lina', TUE, 'pick')).toBe(null);
		expect(resolveEscort(plan, [], 'tom', MON, 'pick')).toBe(null);
	});

	it('Ausnahmen schlagen den Plan', () => {
		const changes = [
			{ memberId: 'lina', day: MON, kind: 'bring', status: 'open', escortId: null },
			{ memberId: 'lina', day: MON, kind: 'pick', status: 'taken', escortId: 'oma' },
			{ memberId: 'tom', day: MON, kind: 'bring', status: 'off', escortId: null },
			// Übernahme an einem Tag ohne Plan
			{ memberId: 'tom', day: TUE, kind: 'pick', status: 'taken', escortId: 'papa' },
			// „taken“ ohne Person zählt als offen
			{ memberId: 'lina', day: TUE, kind: 'bring', status: 'taken', escortId: null }
		];
		expect(resolveEscort(plan, changes, 'lina', MON, 'bring')).toMatchObject({
			status: 'open',
			escortId: null,
			time: '07:30'
		});
		expect(resolveEscort(plan, changes, 'lina', MON, 'pick')).toMatchObject({
			status: 'taken',
			escortId: 'oma',
			time: '16:00'
		});
		expect(resolveEscort(plan, changes, 'tom', MON, 'bring')).toMatchObject({
			status: 'off',
			escortId: null
		});
		expect(resolveEscort(plan, changes, 'tom', TUE, 'pick')).toMatchObject({
			status: 'taken',
			escortId: 'papa',
			time: ''
		});
		expect(resolveEscort(plan, changes, 'lina', TUE, 'bring')?.status).toBe('open');

		const day = escortDay(['lina', 'tom'], plan, changes, MON);
		expect(day.map((e) => `${e.memberId}:${e.kind}:${e.status}`)).toEqual([
			'lina:bring:open',
			'lina:pick:taken',
			'tom:bring:off'
		]);
		expect(escortGaps(day).map((e) => e.memberId)).toEqual(['lina']);
		// Freie Kinder fallen weg
		expect(escortDay(['lina', 'tom'], plan, changes, MON, new Set(['lina']))).toHaveLength(1);
	});

	it('formuliert Sätze und Mitteilungen', () => {
		expect(isEscortKind('bring')).toBe(true);
		expect(isEscortKind('drop')).toBe(false);
		expect(shortDay('2026-12-24')).toBe('Do 24.12.');
		expect(escortSentence('Papa', 'Lina', 'bring', '07:30')).toBe('Papa bringt Lina um 7:30');
		expect(escortSentence('Mama', 'Lina', 'pick', '')).toBe('Mama holt Lina ab');
		expect(escortSentence('Mama', 'Lina', 'pick', '16:05')).toBe('Mama holt Lina um 16:05 ab');
		expect(askNotice('Mama', 'Lina', 'pick', '2026-12-24')).toEqual({
			title: '🙋 Wer kann Lina abholen?',
			body: 'Mama kann am Do 24.12. nicht. Tippen zum Übernehmen.'
		});
		expect(gapNotice('Lina', 'bring', '2026-12-24', '07:30')).toEqual({
			title: '⚠️ Morgen: niemand zum Bringen',
			body: 'Lina am Do 24.12. um 07:30 – wer übernimmt?'
		});
		expect(gapNotice('Lina', 'pick', '2026-12-24', '').body).toBe(
			'Lina am Do 24.12. – wer übernimmt?'
		);
		expect(takenNotice('Papa', 'Lina', 'bring', '2026-12-24')).toEqual({
			title: '✅ Papa übernimmt',
			body: 'Lina bringen am Do 24.12.'
		});
	});
});
