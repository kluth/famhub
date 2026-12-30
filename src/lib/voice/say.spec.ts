import { describe, expect, it } from 'vitest';
import { speechSentences } from './say';

describe('Sätze für die Sprachausgabe', () => {
	it('teilt an Satzenden', () => {
		expect(speechSentences('„Zahnarzt“ ist gelöscht. Sag „zurück“, wenn das falsch war.')).toEqual([
			'„Zahnarzt“ ist gelöscht.',
			'Sag „zurück“, wenn das falsch war.'
		]);
		expect(
			speechSentences('Wie wird das Wetter? Morgen regnet es! Nimm einen Schirm mit.')
		).toEqual(['Wie wird das Wetter?', 'Morgen regnet es!', 'Nimm einen Schirm mit.']);
	});

	it('nicht nach Zahlen und Abkürzungen', () => {
		expect(
			speechSentences('Am 3. März ist Elternabend, z. B. mit Kuchen. Bring Geld mit.')
		).toEqual(['Am 3. März ist Elternabend, z. B. mit Kuchen.', 'Bring Geld mit.']);
		expect(speechSentences('Es ist ca. 5 Uhr. Gleich gibt es Essen.')).toEqual([
			'Es ist ca. 5 Uhr.',
			'Gleich gibt es Essen.'
		]);
	});

	it('hängt sehr kurze Stücke an und räumt auf', () => {
		expect(speechSentences('Okay!  Ich schreibe Milch auf.')).toEqual([
			'Okay! Ich schreibe Milch auf.'
		]);
		expect(speechSentences('Nur ein Satz')).toEqual(['Nur ein Satz']);
		expect(speechSentences('   ')).toEqual([]);
		expect(speechSentences('Fertig. ok')).toEqual(['Fertig. ok']);
	});
});
