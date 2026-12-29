import { describe, expect, it } from 'vitest';
import { topicsOf, topicWords } from './topics';

describe('Themen aus Wissensfragen', () => {
	it('nimmt großgeschriebene Wörter, nicht den Satzanfang und keine Namen', () => {
		expect(topicWords('Warum ist der Himmel blau?')).toEqual(['Himmel']);
		expect(topicWords('Wie groß ist ein Blauwal und frisst er Krill?')).toEqual([
			'Blauwal',
			'Krill'
		]);
		expect(topicWords('Kann Ben schneller laufen als ein Gepard?', ['Ben'])).toEqual(['Gepard']);
		expect(topicWords('Wie alt wird Mama?')).toEqual([]);
		expect(topicWords('Wo wohnt der Weihnachtsmann am Nordpol, am Nordpol?')).toEqual([
			'Weihnachtsmann',
			'Nordpol'
		]);
	});

	it('zählt je Frage einmal und sortiert nach Häufigkeit', () => {
		const questions = [
			'Wie schnell ist ein Gepard?',
			'Warum haben Dinosaurier Federn?',
			'Wann lebten die Dinosaurier?',
			'Was fressen Dinosaurier, Dinosaurier?',
			'Wie weit ist der Mond?'
		];
		expect(topicsOf(questions)).toEqual([
			{ topic: 'Dinosaurier', count: 3 },
			{ topic: 'Gepard', count: 1 },
			{ topic: 'Federn', count: 1 },
			{ topic: 'Mond', count: 1 }
		]);
		expect(topicsOf(questions, [], 1)).toEqual([{ topic: 'Dinosaurier', count: 3 }]);
	});
});
