import { describe, expect, it } from 'vitest';
import {
	ASK_SYSTEM,
	askPrompt,
	BELIEF,
	STORY_SYSTEM,
	builtinJoke,
	cleanSpoken,
	JOKES,
	jokePrompt,
	MAX_STORY,
	storyPrompt,
	TUTOR_SYSTEM,
	tutorPrompt
} from './fun';
import { SPEECH_CHUNK, speechChunks } from './say';

describe('Witze ohne KI', () => {
	it('erzählt nicht gleich wieder denselben', () => {
		const recent = JOKES.slice(0, JOKES.length - 1);
		expect(builtinJoke(recent, () => 0)).toBe(JOKES.at(-1));
	});
	it('erzählt keinen Witz, der mit Daumen runter bewertet wurde', () => {
		expect(builtinJoke([], () => 0, [JOKES[0]])).toBe(JOKES[1]);
		expect(jokePrompt(null, [], ['Flop-Witz'])).toContain('Kam nicht gut an');
		expect(jokePrompt(null, [], ['Flop-Witz'])).toContain('- Flop-Witz');
	});
	it('fängt von vorn an, wenn alle erzählt sind', () => {
		expect(JOKES).toContain(builtinJoke([...JOKES], () => 0.5));
	});
});

describe('Anfragen an die KI', () => {
	it('markiert die Frage als Daten und nennt, wer fragt', () => {
		const prompt = askPrompt('Warum ist der Himmel blau?', { name: 'Lina', child: true, age: 7 });
		expect(prompt).toContain('Lina, ein Kind (7 Jahre)');
		expect(prompt).toContain('<frage>\nWarum ist der Himmel blau?\n</frage>');
		expect(askPrompt('x'.repeat(500), null)).toContain('x'.repeat(300) + '\n</frage>');
		expect(askPrompt('Wie?', null)).toContain('unbekannt');
	});
	it('Witz: die letzten Witze gehen mit, damit es ein neuer wird', () => {
		const prompt = jokePrompt({ name: 'Mama', child: false, age: null }, ['Alter Witz']);
		expect(prompt).toContain('Mama (erwachsen)');
		expect(prompt).toContain('- Alter Witz');
	});
	it('Geschichte: mit oder ohne Thema', () => {
		expect(storyPrompt({ name: 'Ben', child: true, age: 4 }, 'einen Drachen')).toContain(
			'<thema>\neinen Drachen\n</thema>'
		);
		expect(storyPrompt(null, null)).toContain('Thema: frei');
	});
});

describe('cleanSpoken', () => {
	it('entfernt Markdown, Emojis, Aufzählungszeichen und Anführungszeichen', () => {
		expect(cleanSpoken('„**Weil** das Licht 🌈 gestreut wird.“', 200)).toBe(
			'Weil das Licht gestreut wird.'
		);
		expect(cleanSpoken('# Titel\n- Eins.\n- Zwei.', 200)).toBe('Eins. Zwei.');
	});
	it('kürzt an einem Satzende, sonst unbrauchbar', () => {
		const long = `${'Ein Satz. '.repeat(300)}`;
		const out = cleanSpoken(long, MAX_STORY) ?? '';
		expect(out.length).toBeLessThanOrEqual(MAX_STORY);
		expect(out.endsWith('.')).toBe(true);
		expect(cleanSpoken('a'.repeat(100), 50)).toBeNull();
		expect(cleanSpoken('  ', 50)).toBeNull();
	});
});

describe('speechChunks', () => {
	it('lässt kurze Texte ganz', () => {
		expect(speechChunks('Hallo  Lina!')).toEqual(['Hallo Lina!']);
		expect(speechChunks('')).toEqual([]);
	});
	it('teilt lange Texte an Satzenden', () => {
		const text = Array.from({ length: 40 }, (_, i) => `Das ist Satz Nummer ${i + 1}.`).join(' ');
		const parts = speechChunks(text);
		expect(parts.length).toBeGreaterThan(1);
		for (const part of parts) {
			expect(part.length).toBeLessThanOrEqual(SPEECH_CHUNK);
			expect(part.endsWith('.')).toBe(true);
		}
		expect(parts.join(' ')).toBe(text);
	});
	it('ohne Satzende: an Leerzeichen, notfalls hart', () => {
		const words = Array.from({ length: 200 }, () => 'wort').join(' ');
		const parts = speechChunks(words, 100);
		expect(parts.every((p) => p.length <= 100 && !p.startsWith(' '))).toBe(true);
		expect(parts.join(' ')).toBe(words);
		expect(speechChunks('x'.repeat(250), 100)).toEqual([
			'x'.repeat(100),
			'x'.repeat(100),
			'x'.repeat(50)
		]);
	});
});

describe('Kinderglaube', () => {
	it('Fragen und Geschichten verraten das Christkind nicht', () => {
		for (const prompt of [ASK_SYSTEM, STORY_SYSTEM]) {
			expect(prompt).toContain(BELIEF);
		}
		expect(BELIEF).toMatch(/Christkind/);
		expect(BELIEF).toMatch(/Kinder mit/);
		expect(askPrompt('Gibt es das Christkind?', null, '', 'Lina: Christkind')).toContain(
			'<glaube>\nLina: Christkind\n</glaube>'
		);
		expect(storyPrompt(null, null, null)).not.toContain('<glaube>');
	});
});

describe('Hausaufgabenhilfe', () => {
	it('erklärt statt vorzusagen und kürzt die Frage', () => {
		expect(TUTOR_SYSTEM).toContain('NIE das Ergebnis');
		expect(TUTOR_SYSTEM).toContain('ähnlichen Beispiel');
		const p = tutorPrompt(`Was ist 8 durch 4? ${'x'.repeat(500)}`, null);
		expect(p).toContain('<aufgabe>\nWas ist 8 durch 4?');
		expect(p.length).toBeLessThan(600);
	});
});
