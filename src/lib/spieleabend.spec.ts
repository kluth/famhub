import { describe, expect, it } from 'vitest';
import {
	ANSWER_MARKS,
	ESTIMATES,
	QUIZ,
	WHO,
	estimatePoints,
	isRoomCode,
	normalizeCode,
	parseEstimate,
	partyStandings,
	pickQuestions,
	playerName,
	quizPoints,
	ranking,
	roomCode,
	whoPoints
} from './spieleabend';

/** Vorhersagbarer Zufall für Tests */
function seeded(seed = 1) {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}

describe('Raum-Codes', () => {
	it('hat vier Buchstaben ohne I und O', () => {
		const random = seeded(7);
		for (let i = 0; i < 200; i++) {
			const code = roomCode(random);
			expect(code).toMatch(/^[A-Z]{4}$/);
			expect(code).not.toMatch(/[IO]/);
			expect(isRoomCode(code)).toBe(true);
		}
		expect(roomCode(() => 0)).toBe('AAAA');
		expect(roomCode(() => 0.9999)).toBe('ZZZZ');
	});

	it('normalisiert Eingaben vom Handy', () => {
		expect(normalizeCode(' ab-cd ')).toBe('ABCD');
		expect(normalizeCode('abcdef')).toBe('ABCD');
		expect(isRoomCode('ABC')).toBe(false);
		expect(isRoomCode('ABIO')).toBe(false);
		expect(isRoomCode('abcd')).toBe(false);
	});
});

describe('Namen', () => {
	it('kürzt, säubert und macht eindeutig', () => {
		expect(playerName('  Lina  ', [])).toBe('Lina');
		expect(playerName('Lina', ['lina'])).toBe('Lina 2');
		expect(playerName('Lina', ['Lina', 'Lina 2'])).toBe('Lina 3');
		expect(playerName('', [])).toBe('Gast');
		expect(playerName('A\u0000B\nC', [])).toBe('ABC');
		expect(playerName('Maximilian-Alexander', [])).toHaveLength(16);
		expect(playerName('Maximilian-Alexander', ['Maximilian-Alexa'])).toBe('Maximilian-Al 2');
	});
});

describe('Fragen', () => {
	it('hat gültige Quizfragen', () => {
		expect(QUIZ.length).toBeGreaterThanOrEqual(30);
		for (const q of QUIZ) {
			expect(q.options).toHaveLength(4);
			expect(new Set(q.options).size).toBe(4);
			expect(q.answer).toBeGreaterThanOrEqual(0);
			expect(q.answer).toBeLessThan(4);
		}
		expect(new Set(QUIZ.map((q) => q.q)).size).toBe(QUIZ.length);
		expect(ESTIMATES.every((e) => e.answer > 0 && e.unit)).toBe(true);
		expect(WHO.every((w) => w.q.startsWith('Wer von uns'))).toBe(true);
		expect(ANSWER_MARKS).toHaveLength(4);
	});

	it('mischt ohne Wiederholung und beachtet Kinderfragen', () => {
		const picked = pickQuestions(QUIZ, 8, seeded(3), { level: 'kinder' });
		expect(picked).toHaveLength(8);
		expect(new Set(picked.map((p) => p.q)).size).toBe(8);
		expect(picked.every((p) => p.kids)).toBe(true);
		const again = pickQuestions(QUIZ, 8, seeded(3), {
			level: 'kinder',
			used: picked.map((p) => p.q)
		});
		expect(again.some((p) => picked.includes(p))).toBe(false);
	});

	it('nimmt alte Fragen wieder, wenn zu wenig neue da sind', () => {
		const bank = [{ q: 'a' }, { q: 'b' }, { q: 'c' }];
		expect(pickQuestions(bank, 2, seeded(1), { used: ['a', 'b'] })).toHaveLength(2);
		expect(pickQuestions(bank, 5, seeded(1))).toHaveLength(3);
	});
});

describe('Punkte', () => {
	it('Quiz: richtig plus Tempo', () => {
		expect(quizPoints(false, 20_000, 20_000)).toBe(0);
		expect(quizPoints(true, 20_000, 20_000)).toBe(1000);
		expect(quizPoints(true, 10_000, 20_000)).toBe(750);
		expect(quizPoints(true, 0, 20_000)).toBe(500);
		expect(quizPoints(true, -5, 20_000)).toBe(500);
		expect(quizPoints(true, 30_000, 20_000)).toBe(1000);
		expect(quizPoints(true, 5, 0)).toBe(0);
	});

	it('Schätzen: die nächsten drei, Volltreffer extra, Gleichstand gleich', () => {
		const points = estimatePoints(
			[
				{ playerId: 'a', value: 100 },
				{ playerId: 'b', value: 90 },
				{ playerId: 'c', value: 110 },
				{ playerId: 'd', value: 50 },
				{ playerId: 'e', value: 10 }
			],
			100
		);
		expect(points).toEqual({ a: 1500, b: 600, c: 600, d: 300, e: 0 });
		expect(estimatePoints([{ playerId: 'x', value: 3 }], 100)).toEqual({ x: 1000 });
		expect(estimatePoints([], 5)).toEqual({});
	});

	it('Wer von uns: Mehrheit und Ruhm', () => {
		const r = whoPoints([
			{ playerId: 'a', target: 'b' },
			{ playerId: 'b', target: 'b' },
			{ playerId: 'c', target: 'a' }
		]);
		expect(r.counts).toEqual({ b: 2, a: 1 });
		expect(r.top).toEqual(['b']);
		expect(r.points).toEqual({ a: 500, b: 700 });
		const tie = whoPoints([
			{ playerId: 'a', target: 'b' },
			{ playerId: 'b', target: 'a' }
		]);
		expect(tie.top.sort()).toEqual(['a', 'b']);
		expect(tie.points).toEqual({ a: 700, b: 700 });
		expect(whoPoints([])).toEqual({ points: {}, counts: {}, top: [] });
	});

	it('liest Schätzungen wie am Handy getippt', () => {
		expect(parseEstimate('2.962')).toBe(2962);
		expect(parseEstimate(' 3,5 ')).toBe(3.5);
		expect(parseEstimate('1 000')).toBe(1000);
		expect(parseEstimate('-4')).toBe(-4);
		expect(parseEstimate('zwölf')).toBeNull();
		expect(parseEstimate('')).toBeNull();
		expect(parseEstimate('1e5')).toBeNull();
		expect(parseEstimate('99999999999')).toBeNull();
	});

	it('Platzierung mit Gleichstand', () => {
		expect(
			ranking([
				{ n: 'a', score: 5 },
				{ n: 'b', score: 9 },
				{ n: 'c', score: 5 },
				{ n: 'd', score: 1 }
			]).map((p) => `${p.n}${p.place}`)
		).toEqual(['b1', 'a2', 'c2', 'd4']);
	});

	it('Spielstand zum Vorlesen', () => {
		expect(partyStandings([])).toBe('Noch spielt niemand mit.');
		expect(partyStandings([{ name: 'Lina', score: 1 }])).toBe('Lina führt mit 1 Punkt.');
		expect(
			partyStandings([
				{ name: 'Ben', score: 900 },
				{ name: 'Lina', score: 1500 },
				{ name: 'Tom', score: 0 },
				{ name: 'Mia', score: 20 }
			])
		).toBe('Lina führt mit 1.500 Punkten. Dahinter Ben mit 900, Mia mit 20.');
		expect(
			partyStandings([
				{ name: 'A', score: 7 },
				{ name: 'B', score: 7 }
			])
		).toBe('Gleichstand: A und B mit je 7 Punkten.');
	});
});
