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
	whoPoints,
	awards,
	isGameKind,
	checkGuess,
	drawerPoints,
	emptyStats,
	guessPoints,
	introLine,
	normalizeGuess,
	podiumLine,
	revealLine,
	streakBonus,
	wordHint,
	WORDS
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

describe('isGameKind', () => {
	it('kennt nur die vier Spiele', () => {
		expect(isGameKind('kritzeln')).toBe(true);
		expect(isGameKind('quiz')).toBe(true);
		expect(isGameKind('poker')).toBe(false);
		expect(isGameKind(3)).toBe(false);
	});
});

describe('Kritzel-Duell', () => {
	it('erkennt Tipps großzügig, knapp daneben ist knapp', () => {
		const haus = { q: 'Haus', alt: ['häuschen'] };
		expect(normalizeGuess(' Fußball!! ')).toBe('fussball');
		expect(checkGuess('Haus', haus)).toBe('richtig');
		expect(checkGuess('ein HAUS', haus)).toBe('richtig');
		expect(checkGuess('Häuser', haus)).toBe('falsch');
		expect(checkGuess('Hause', haus)).toBe('richtig');
		expect(checkGuess('Häuschen', haus)).toBe('richtig');
		expect(checkGuess('Haut', haus)).toBe('knapp');
		expect(checkGuess('Baum', haus)).toBe('falsch');
		expect(checkGuess('', haus)).toBe('falsch');
		expect(checkGuess('Regen schirm', { q: 'Regenschirm', alt: [] })).toBe('richtig');
		expect(checkGuess('Dino', { q: 'Dinosaurier', alt: ['dino'] })).toBe('richtig');
		// kurze Wörter: kein „knapp“, sonst wäre alles knapp
		expect(checkGuess('Eis', { q: 'Uhr', alt: [] })).toBe('falsch');
	});

	it('Tipps verraten nach und nach Buchstaben, nie alle', () => {
		expect(wordHint('Haus', 0)).toBe('_ _ _ _');
		expect(wordHint('Haus', 1).replace(/[ _]/g, '')).toHaveLength(1);
		expect(wordHint('Haus', 2).replace(/[ _]/g, '')).toHaveLength(2);
		expect(wordHint('Uhr', 5).replace(/[ _]/g, '')).toHaveLength(1);
	});

	it('Punkte und Begriffe', () => {
		expect(guessPoints(75_000, 75_000)).toBe(1000);
		expect(guessPoints(0, 75_000)).toBe(300);
		expect(guessPoints(1, 0)).toBe(0);
		expect(drawerPoints(0)).toBe(0);
		expect(drawerPoints(2)).toBe(500);
		expect(drawerPoints(9)).toBe(1000);
		expect(streakBonus(1)).toBe(0);
		expect(streakBonus(2)).toBe(100);
		expect(streakBonus(9)).toBe(300);
		expect(new Set(WORDS.map((w) => w.q)).size).toBe(WORDS.length);
		expect(WORDS.filter((w) => w.kids).length).toBeGreaterThan(50);
	});
});

describe('Moderator', () => {
	const r = () => 0;
	it('kündigt an und kommentiert', () => {
		expect(introLine('quiz', 1, 5, 'Frage?', r)).toBe('Los geht es mit der ersten Frage. Frage?');
		expect(introLine('quiz', 5, 5, 'F?', r)).toMatch(/^Letzte Frage/);
		expect(introLine('quiz', 3, 5, 'F?', r)).toBe('Frage 3! F?');
		expect(introLine('kritzeln', 1, 3, 'Haus', r, 'Ben')).toContain('Ben');
		expect(introLine('kritzeln', 3, 3, 'Haus', r, 'Ben')).toMatch(/^Letzte Runde/);
		const base = { players: 3, answered: 3, correct: [] as string[] };
		expect(revealLine({ ...base, kind: 'quiz', answered: 0 }, r)).toMatch(/Hallo/);
		expect(revealLine({ ...base, kind: 'quiz' }, r)).toMatch(/niemand/);
		expect(revealLine({ ...base, kind: 'quiz', correct: ['A', 'B', 'C'] }, r)).toMatch(/Alle/);
		expect(
			revealLine(
				{
					...base,
					kind: 'quiz',
					correct: ['A', 'B'],
					fastest: 'A',
					streak: { name: 'A', count: 3 }
				},
				r
			)
		).toBe('Richtig! Am schnellsten war A. A ist on fire!');
		expect(revealLine({ ...base, kind: 'quiz', correct: ['A'] }, r)).toBe('Richtig lag A.');
		expect(revealLine({ ...base, kind: 'quiz', correct: ['A', 'B'] }, r)).toBe(
			'Richtig lagen A und B.'
		);
		expect(revealLine({ ...base, kind: 'schaetzen', exact: ['B'] }, r)).toMatch(/ganz genau/);
		expect(revealLine({ ...base, kind: 'schaetzen', closest: ['A', 'B'] }, r)).toBe(
			'Am nächsten dran: A und B.'
		);
		expect(revealLine({ ...base, kind: 'schaetzen' }, r)).toMatch(/Niemand/);
		expect(revealLine({ ...base, kind: 'wer', top: ['C'] }, r)).toContain('C');
		expect(revealLine({ ...base, kind: 'wer' }, r)).toMatch(/Keine Mehrheit/);
		const k = { ...base, kind: 'kritzeln' as const, word: 'Haus', drawer: 'Ben' };
		expect(revealLine(k, r)).toMatch(/Fotos/);
		expect(revealLine({ ...k, correct: ['A', 'C'] }, r)).toMatch(/Maltalent/);
		expect(revealLine({ ...k, correct: ['A'] }, r)).toBe('Haus! Als Erstes erkannt hat es A.');
		expect(podiumLine(['Lina'])).toMatch(/Lina/);
		expect(podiumLine(['A', 'B'])).toMatch(/Unentschieden/);
		expect(podiumLine([])).toMatch(/Spieleabend/);
	});

	it('vergibt Ehrenpreise nur, wenn sie verdient sind', () => {
		const s = (over: Partial<ReturnType<typeof emptyStats>>) => ({ ...emptyStats(), ...over });
		expect(awards([{ name: 'A', stats: emptyStats() }])).toEqual([]);
		const list = awards([
			{ name: 'A', stats: s({ fastestMs: 1234, bestStreak: 3, answers: 2, answerMs: 2000 }) },
			{ name: 'B', stats: s({ fastestMs: 5000, exact: 1, drawn: 2, answers: 2, answerMs: 20000 }) },
			{ name: 'C', stats: s({ guessed: 3, votes: 4, reactions: 9, closest: 3 }) }
		]);
		expect(list.map((a) => `${a.icon} ${a.name}`)).toEqual([
			'🚀 A',
			'🔥 A',
			'🎯 B',
			'🎨 B',
			'🕵️ C',
			'👑 C'
		]);
		expect(list[0].detail).toBe('richtig nach 1,2 s');
		const calm = awards([
			{ name: 'A', stats: s({ answers: 2, answerMs: 2000 }) },
			{ name: 'B', stats: s({ answers: 2, answerMs: 9000, closest: 2 }) }
		]);
		expect(calm.map((a) => a.title)).toEqual(['Bauchgefühl', 'Die Ruhe selbst']);
	});
});
