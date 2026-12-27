import { describe, expect, it } from 'vitest';
import {
	THRESHOLDS,
	bestProbe,
	identify,
	noteText,
	recognitionNotes,
	shouldRefresh,
	type RecognitionEntry,
	type SampleState
} from './biometrics';

const limits = THRESHOLDS.face.normal;
const now = new Date('2026-12-27T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

describe('shouldRefresh', () => {
	const strong = { ok: true as const, memberId: 'a', score: 0.8, runnerUp: 0.3 };
	it('lernt nur bei sehr sicheren Treffern', () => {
		expect(shouldRefresh(strong, limits, daysAgo(10), now)).toBe(true);
		expect(shouldRefresh({ ...strong, score: limits.min + 0.05 }, limits, daysAgo(10), now)).toBe(
			false
		);
		expect(shouldRefresh({ ...strong, runnerUp: 0.75 }, limits, daysAgo(10), now)).toBe(false);
		expect(shouldRefresh({ ok: false, reason: 'unsure', score: 0.9 }, limits, null, now)).toBe(
			false
		);
	});
	it('höchstens einmal pro Woche', () => {
		expect(shouldRefresh(strong, limits, daysAgo(3), now)).toBe(false);
		expect(shouldRefresh(strong, limits, daysAgo(7), now)).toBe(true);
		expect(shouldRefresh(strong, limits, null, now)).toBe(true);
	});
});

describe('bestProbe', () => {
	it('nimmt die Aufnahme, die am besten passt', () => {
		const samples = [
			[1, 0, 0],
			[0.9, 0.1, 0]
		];
		expect(
			bestProbe(
				[
					[0, 1, 0],
					[1, 0.05, 0]
				],
				samples
			)
		).toEqual([1, 0.05, 0]);
		expect(bestProbe([], samples)).toBeNull();
	});
});

describe('identify: Kandidat bei Fehlschlag', () => {
	it('nennt die vermutete Person', () => {
		const profiles = [
			{
				memberId: 'a',
				samples: [
					[1, 0],
					[1, 0],
					[1, 0]
				]
			},
			{
				memberId: 'b',
				samples: [
					[0.99, 0.1],
					[0.99, 0.1],
					[0.99, 0.1]
				]
			}
		];
		const r = identify([[1, 0.05]], profiles, limits);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.candidate).toMatch(/^[ab]$/);
		const only = identify([[0, 1]], profiles, limits, 'a');
		expect(only).toMatchObject({ ok: false, reason: 'unknown', candidate: 'a' });
	});
});

describe('recognitionNotes', () => {
	const sample = (o: Partial<SampleState> = {}): SampleState => ({
		memberId: 'lina',
		kind: 'face',
		count: 8,
		outdated: 0,
		newest: daysAgo(20),
		...o
	});
	const hit = (score: number, d: number, o: Partial<RecognitionEntry> = {}): RecognitionEntry => ({
		memberId: 'lina',
		kind: 'face',
		ok: true,
		score,
		at: daysAgo(d),
		...o
	});
	const limitsOf = () => limits;

	it('warnt, wenn die letzten Treffer knapp sind', () => {
		const entries = [0.62, 0.61, 0.63, 0.62, 0.6].map((s, i) => hit(s, i));
		expect(recognitionNotes(entries, [sample()], limitsOf, now)).toEqual([
			{ memberId: 'lina', kind: 'face', reason: 'weak', score: 0.62 }
		]);
	});
	it('ruhig bei guten Treffern, zu wenigen oder alten Treffern', () => {
		const good = [0.8, 0.75, 0.82, 0.79, 0.8].map((s, i) => hit(s, i));
		expect(recognitionNotes(good, [sample()], limitsOf, now)).toEqual([]);
		const few = [0.61, 0.61].map((s, i) => hit(s, i));
		expect(recognitionNotes(few, [sample()], limitsOf, now)).toEqual([]);
		const old = [0.61, 0.61, 0.61, 0.61, 0.61].map((s) => hit(s, 40));
		expect(recognitionNotes(old, [sample()], limitsOf, now)).toEqual([]);
		const other = [0.61, 0.61, 0.61, 0.61, 0.61].map((s) => hit(s, 1, { memberId: 'tom' }));
		expect(recognitionNotes(other, [sample()], limitsOf, now)).toEqual([]);
	});
	it('alte Aufnahmen und Modellwechsel', () => {
		expect(recognitionNotes([], [sample({ newest: daysAgo(200) })], limitsOf, now)).toEqual([
			{ memberId: 'lina', kind: 'face', reason: 'stale' }
		]);
		expect(
			recognitionNotes([], [sample({ count: 0, outdated: 6, newest: null })], limitsOf, now)
		).toEqual([{ memberId: 'lina', kind: 'face', reason: 'outdated' }]);
		expect(recognitionNotes([], [sample({ count: 0, newest: null })], limitsOf, now)).toEqual([]);
	});
	it('Texte', () => {
		expect(noteText({ memberId: 'x', kind: 'voice', reason: 'weak' }, 'Lina')).toBe(
			'Lina: Stimme wird nur noch knapp erkannt – bitte neu einlernen.'
		);
		expect(noteText({ memberId: 'x', kind: 'face', reason: 'outdated' }, 'Tom')).toContain(
			'Nach einem Update'
		);
	});
});
