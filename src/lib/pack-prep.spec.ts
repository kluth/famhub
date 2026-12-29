import { describe, expect, it } from 'vitest';
import { packPrep, prepNotice } from './pack-prep';

describe('Mitbringsel mit Vorlauf (P21c)', () => {
	it('erkennt, was gebacken oder besorgt werden muss', () => {
		expect(packPrep('Kuchen fürs Sommerfest')).toBe('bake');
		expect(packPrep('Etwas fürs Buffet')).toBe('bake');
		expect(packPrep('Obstsalat')).toBe('bake');
		expect(packPrep('Kostüm für Fasching')).toBe('buy');
		expect(packPrep('Leerer Schuhkarton')).toBe('buy');
		expect(packPrep('Laterne')).toBe('buy');
		expect(packPrep('Rucksack')).toBeNull();
		expect(packPrep('5 € für Eintritt')).toBeNull();
		expect(packPrep('Turnbeutel')).toBeNull();
	});
	it('formuliert den Hinweis am Vorabend', () => {
		expect(prepNotice([{ item: 'Kuchen', child: 'Lina' }])).toEqual({
			title: 'Heute Abend vorbereiten: Kuchen (Lina)',
			body: 'Wird morgen mitgenommen – also heute backen oder fertig machen.'
		});
		expect(
			prepNotice([
				{ item: 'Kuchen', child: 'Lina' },
				{ item: 'Obstsalat', child: null }
			])
		).toEqual({
			title: 'Heute Abend vorbereiten',
			body: 'Morgen kommt mit: Kuchen (Lina), Obstsalat.'
		});
	});
});
