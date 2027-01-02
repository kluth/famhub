import { describe, expect, it } from 'vitest';
import {
	DEFAULT_LISTS,
	DEFAULT_TEMPLATES,
	expandTemplate,
	fillTemplate,
	joinGerman,
	matchTemplate,
	placeholders,
	splitItems,
	templateProblem,
	type ChoreList,
	type ChoreTemplate
} from './templates';

const lists: ChoreList[] = DEFAULT_LISTS.map((l, i) => ({ id: `l${i}`, ...l }));
const templates: ChoreTemplate[] = DEFAULT_TEMPLATES.map((t, i) => ({ id: `t${i}`, ...t }));

describe('Aufgaben-Vorlagen', () => {
	it('findet Platzhalter und füllt sie', () => {
		expect(placeholders('{Ding} ins {Raum} bringen, {Raum}')).toEqual(['Ding', 'Raum']);
		expect(placeholders('Tisch decken')).toEqual([]);
		expect(fillTemplate('{Raum} aufräumen', { Raum: 'Bad' })).toBe('Bad aufräumen');
		expect(fillTemplate('im {Raum}  staubsaugen', { Raum: 'Flur' })).toBe('Im Flur staubsaugen');
		expect(fillTemplate('{Raum} aufräumen', {})).toBe('Raum aufräumen');
	});

	it('verbindet Auswahlen auf Deutsch', () => {
		expect(joinGerman([])).toBe('');
		expect(joinGerman(['Bad'])).toBe('Bad');
		expect(joinGerman(['Bad', 'Flur'])).toBe('Bad und Flur');
		expect(joinGerman(['Bad', 'Flur', 'Küche'])).toBe('Bad, Flur und Küche');
	});

	it('einzeln: je Auswahl eine Aufgabe, zusammen: eine', () => {
		expect(expandTemplate('{Raum} saugen', { Raum: ['Bad', 'Flur'] })).toEqual([
			'Bad saugen',
			'Flur saugen'
		]);
		expect(expandTemplate('{Raum} saugen', { Raum: ['Bad', 'Flur'] }, true)).toEqual([
			'Bad und Flur saugen'
		]);
		expect(
			expandTemplate('{Ding} ins {Raum}', { Ding: ['Schuhe', 'Jacken'], Raum: ['Flur'] })
		).toEqual(['Schuhe ins Flur', 'Jacken ins Flur']);
		expect(expandTemplate('{Raum} saugen', { Raum: [] })).toEqual([]);
		expect(expandTemplate('Tisch decken', {})).toEqual(['Tisch decken']);
		const many = Array.from({ length: 20 }, (_, i) => `R${i}`);
		expect(expandTemplate('{Raum} saugen', { Raum: many })).toHaveLength(12);
	});

	it('prüft Vorlagen', () => {
		expect(templateProblem('{Raum} aufräumen', ['Raum'])).toBeNull();
		expect(templateProblem('{raum} aufräumen', ['Raum'])).toBeNull();
		expect(templateProblem('', ['Raum'])).toMatch(/Text/);
		expect(templateProblem('{Zimmer} putzen', ['Raum'])).toMatch(/Keine Auswahlliste „Zimmer“/);
		expect(templateProblem('{Raum aufräumen', ['Raum'])).toMatch(/\{Raum\}/);
		expect(templateProblem('x'.repeat(61), ['Raum'])).toMatch(/60/);
	});

	it('teilt Einträge', () => {
		expect(splitItems('Küche, Bad; Flur\n Bad ,')).toEqual(['Küche', 'Bad', 'Flur']);
	});

	it('erkennt Vorlagen im Gesprochenen', () => {
		expect(matchTemplate('das Bad aufräumen', templates, lists)).toMatchObject({
			template: { title: '{Raum} aufräumen' },
			titles: ['Bad aufräumen']
		});
		expect(matchTemplate('Küche und Flur saugen', templates, lists)?.titles).toEqual([
			'Küche saugen',
			'Flur saugen'
		]);
		expect(matchTemplate('räum die Küche auf', templates, lists)?.titles).toEqual([
			'Küche aufräumen'
		]);
		expect(matchTemplate('das Geschirr wegräumen', templates, lists)?.titles).toEqual([
			'Geschirr wegräumen'
		]);
		expect(matchTemplate('Rasen mähen', templates, lists)).toBeNull();
		// festes Wort fehlt
		expect(matchTemplate('Bad putzen', templates, lists)).toBeNull();
	});
});
