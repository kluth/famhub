import { describe, expect, it } from 'vitest';
import { compareReading, normWord, parsePage, sameWord } from './reading';

const PAGE =
	'Der kleine Drache Fridolin wohnte in einer Höhle. Jeden Morgen flog er über den Wald.';

describe('Hör mir zu', () => {
	it('Seitentext aus der KI-Antwort', () => {
		expect(parsePage({ text: '  Der  kleine\nDrache ' })).toBe('Der kleine Drache');
		expect(parsePage(null)).toBe('');
		expect(parsePage({ text: 3 })).toBe('');
	});

	it('Wörter vergleichen: Satzzeichen, Umlaute, kleine Verhörer bei langen Wörtern', () => {
		expect(normWord('Höhle.')).toBe('hohle');
		expect(normWord('Straße,')).toBe('strasse');
		expect(sameWord('fridolin', 'fridolien')).toBe(true);
		expect(sameWord('drache', 'drachen')).toBe(true);
		expect(sameWord('den', 'dem')).toBe(false);
		expect(sameWord('wald', 'welt')).toBe(false);
	});

	it('alles richtig gelesen', () => {
		const r = compareReading(PAGE, PAGE.toLowerCase().replace(/[.]/g, ''), 'Ben');
		expect(r.correct).toBe(15);
		expect(r.rest).toBe(0);
		expect(r.practice).toEqual([]);
		expect(r.praise).toBe('Wow, super gelesen, Ben! Das klang richtig flüssig.');
	});

	it('ausgelassene und falsche Wörter werden zum Üben vorgeschlagen', () => {
		const r = compareReading(
			PAGE,
			'der kleine drache wohnte in einer hülle jeden morgen flog er über den wald'
		);
		expect(r.words.filter((w) => !w.ok).map((w) => w.word)).toEqual(['Fridolin', 'Höhle.']);
		expect(r.practice).toEqual(['Fridolin', 'Höhle']);
		expect(r.praise).toBe('Toll gelesen! Diese Wörter üben wir noch: „Fridolin“ und „Höhle“.');
	});

	it('nur den Anfang gelesen: der Rest zählt nicht als Fehler', () => {
		const r = compareReading(PAGE, 'Der kleine Drache Fridolin wohnte in einer Höhle');
		expect(r.words).toHaveLength(8);
		expect(r.rest).toBe(7);
		expect(r.practice).toEqual([]);
	});

	it('nichts verstanden', () => {
		const r = compareReading(PAGE, '');
		expect(r.words).toEqual([]);
		expect(r.praise).toBe(
			'Ich habe dich leider nicht gut verstanden. Lies einfach nochmal laut vor.'
		);
	});

	it('höchstens fünf Übungswörter, längste zuerst, keine Doppelten', () => {
		const page =
			'Schmetterlinge Abenteuer Regenbogen Zauberer Geheimnis Prinzessin Schmetterlinge ja';
		const r = compareReading(page, 'ja');
		expect(r.practice).toEqual([
			'Schmetterlinge',
			'Regenbogen',
			'Prinzessin',
			'Abenteuer',
			'Geheimnis'
		]);
		expect(r.praise).toMatch(/^Schön, dass du vorliest!/);
	});
});
