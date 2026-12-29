import { describe, expect, it } from 'vitest';
import {
	answerRound,
	feedback,
	germanNumber,
	kindFor,
	nextTricky,
	parseRows,
	parseSheet,
	parseWordList,
	sheetSpeech,
	parseWords,
	roundDone,
	roundSpeech,
	spokenAnswer,
	taskSpeech,
	timesRound,
	timesTask,
	wordsRound,
	type Round
} from './drill';

const seq = (...xs: number[]) => {
	let i = 0;
	return () => xs[i++ % xs.length];
};
const start = (tasks: Round['tasks']): Round => ({
	tasks,
	index: 0,
	wrong: [],
	right: 0,
	retry: 0
});

describe('Lern-Übungen', () => {
	it('liest Wörter und Reihen', () => {
		expect(parseWords('Fahrrad, Straße\n  Fahrrad ; fahrrad\n\n')).toEqual([
			'Fahrrad',
			'Straße',
			'fahrrad'
		]);
		expect(parseWords('a'.repeat(50))[0]).toHaveLength(40);
		expect(parseWords(Array.from({ length: 50 }, (_, i) => `W${i}`).join(','))).toHaveLength(40);
		expect(parseRows(['7', '3', '3', '11', '0', 'x', '10'])).toEqual([3, 7, 10]);
		expect(kindFor('times')).toBe('times');
		expect(kindFor('diktat')).toBe('words');
	});

	it('baut Einmaleins-Runden: schwierige zuerst, keine Doppelten', () => {
		const round = timesRound([7], ['3 × 4', 'Quatsch'], seq(0), 5);
		expect(round.map((t) => t.q)).toEqual(['3 × 4', '7 × 1', '7 × 2', '7 × 3', '7 × 4']);
		expect(round[0]).toEqual({ q: '3 × 4', a: '12', say: 'Was ist 3 mal 4?' });
		const all = timesRound([2], [], Math.random, 20);
		expect(new Set(all.map((t) => t.q)).size).toBe(10);
		expect(timesRound([], [], seq(0.999), 1)[0].q).toBe('10 × 10');
	});

	it('mischt Lernwörter, schwierige zuerst', () => {
		const r = wordsRound(['Hund', 'Katze', 'Maus'], ['Maus', 'Vogel'], seq(0));
		expect(r[0]).toEqual({ q: 'Maus', a: 'Maus', say: 'Schreib: Maus.' });
		expect(r.map((t) => t.q).toSorted()).toEqual(['Hund', 'Katze', 'Maus']);
		expect(wordsRound(['A', 'B', 'C'], [], seq(0)).map((t) => t.q)).toEqual(['B', 'C', 'A']);
	});

	it('versteht Zahlen bis 100', () => {
		expect(germanNumber('56')).toBe(56);
		expect(germanNumber('sechsundfuenfzig')).toBe(56);
		expect(germanNumber('einundzwanzig')).toBe(21);
		expect(germanNumber('nullundzwanzig')).toBeNull();
		expect(germanNumber('siebzehn')).toBe(17);
		expect(germanNumber('dreissig')).toBe(30);
		expect(germanNumber('hundert')).toBe(100);
		expect(germanNumber('null')).toBe(0);
		expect(germanNumber('hallo')).toBeNull();
		expect(spokenAnswer('die antwort ist 56')).toBe(56);
		expect(spokenAnswer('ich glaube das sind zweiundvierzig')).toBe(42);
		expect(spokenAnswer('sechs und fuenfzig')).toBe(56);
		expect(spokenAnswer('macht 12')).toBe(12);
		expect(spokenAnswer('zwei milch')).toBeNull();
		expect(spokenAnswer('es ist 12 uhr')).toBeNull();
	});

	it('wertet Antworten und wiederholt Falsches einmal am Ende', () => {
		let r = start([timesTask(3, 4), timesTask(7, 8)]);
		r = answerRound(r, true);
		r = answerRound(r, false);
		expect(r.tasks.map((t) => t.q)).toEqual(['3 × 4', '7 × 8', '7 × 8']);
		expect(roundDone(r)).toBe(false);
		expect(taskSpeech(r, 'times')).toBe('Nochmal: Was ist 7 mal 8?');
		r = answerRound(r, false);
		expect(r.tasks).toHaveLength(3);
		expect(roundDone(r)).toBe(true);
		expect(r).toMatchObject({ right: 1, wrong: ['7 × 8'], retry: 1 });
		expect(roundSpeech(r, 'times')).toBe(
			'Geschafft! 1 von 2 gleich richtig. Nächstes Mal kommen nochmal dran: 7 × 8.'
		);
		expect(taskSpeech(r, 'times')).toBe(roundSpeech(r, 'times'));
		expect(answerRound(r, true)).toBe(r);
		expect(nextTricky(['3 × 4', '9 × 9'], r)).toEqual(['7 × 8', '9 × 9']);
	});

	it('sagt Aufgaben und Ergebnisse an', () => {
		const ok = answerRound(start([timesTask(2, 2)]), true);
		expect(roundSpeech(ok, 'times')).toBe('Super! Alle 1 richtig.');
		const many = start(['A', 'B', 'C', 'D', 'E'].map((w) => ({ q: w, a: w, say: w })));
		let r = many;
		for (let i = 0; i < 5; i++) r = answerRound(r, false);
		expect(roundSpeech(r, 'words')).toMatch(/A, B, C, D und mehr\.$/);
		expect(roundSpeech(r, 'diktat')).toBe(
			'Fertig – das waren 5 Wörter. Vergleich jetzt mit der Liste oder halt das Blatt in die Kamera.'
		);
		expect(taskSpeech(many, 'words')).toBe('Schau dir das Wort an: A.');
		expect(taskSpeech(start(wordsRound(['Hund'], [])), 'diktat')).toBe('Schreib: Hund.');
		expect(feedback(timesTask(7, 8), 56)).toEqual({ correct: true, say: 'Richtig!' });
		expect(feedback(timesTask(7, 8), 54)).toEqual({ correct: false, say: 'Fast. 7 × 8 ist 56.' });
		expect(feedback(timesTask(7, 8), null)).toEqual({
			correct: false,
			say: 'Kein Problem. 7 × 8 ist 56.'
		});
	});

	it('prüft die Blatt-Korrektur der KI', () => {
		const words = ['Fahrrad', 'Straße'];
		const items = parseSheet(
			{
				items: [
					{ word: 'Fahrrad', written: 'Fahrad', ok: true, hint: 'Doppel-r' },
					{ word: 'Straße', written: 'Straße', ok: true, hint: 'egal' },
					{ word: 'Straße', written: 'x', ok: false, hint: '' },
					{ word: 'Haus', written: 'Haus', ok: true, hint: '' },
					null
				]
			},
			words
		);
		expect(items).toEqual([
			{ word: 'Fahrrad', written: 'Fahrad', ok: false, hint: 'Doppel-r' },
			{ word: 'Straße', written: 'Straße', ok: true, hint: '' }
		]);
		expect(parseSheet(null, words)).toEqual([]);
		expect(parseSheet({ items: 'x' }, words)).toEqual([]);
		expect(sheetSpeech(items)).toBe('1 von 2 richtig. Schau nochmal: Fahrrad.');
		expect(sheetSpeech([items[1]])).toBe('Das Wort ist richtig – super!');
		expect(sheetSpeech([items[1], items[1]])).toBe('Alle 2 Wörter richtig – super!');
		expect(sheetSpeech([])).toMatch(/^Das Blatt konnte ich nicht lesen/);
	});
});

describe('Lernwörter vom Foto', () => {
	it('übernimmt nur Text, ohne Doppelte und Trennzeichen', () => {
		expect(parseWordList({ words: ['Hase', 'Igel', 'Hase', 3, 'Rot, Blau'] })).toEqual([
			'Hase',
			'Igel',
			'Rot Blau'
		]);
		expect(parseWordList({ words: 'Hase' })).toEqual([]);
		expect(parseWordList(null)).toEqual([]);
	});
});
