import { describe, expect, it } from 'vitest';
import {
	ALIAS_SCHEMA,
	aliasPrompt,
	aliasSystem,
	cleanTerm,
	offerAliases,
	parseAliasAnswer,
	parseTerms,
	ruleTerms,
	searchQueries
} from './aliases.js';

describe('Andere Namen nach Regeln', () => {
	it('Umgangs- und Markennamen', () => {
		expect(ruleTerms('Tempos')).toEqual(['Taschentücher']);
		expect(ruleTerms('O-Saft')).toEqual(['Orangensaft']);
		expect(ruleTerms('H-Milch')).toEqual(['haltbare Milch']);
		expect(ruleTerms('Semmeln')).toEqual(['Brötchen']);
		expect(ruleTerms('Klopapier')).toEqual(['Toilettenpapier']);
		expect(ruleTerms('Nutella')).toEqual(['Nuss-Nougat-Creme']);
	});
	it('einzelne Wörter, Zusätze und Einzahl', () => {
		expect(ruleTerms('TK Erbsen')).toEqual(['Tiefkühl Erbsen']);
		expect(ruleTerms('Bio-Äpfel (süß)')).toEqual(['Äpfel', 'Apfel']);
		expect(ruleTerms('Milch 3,5 %')).toEqual(['Milch']);
		expect(ruleTerms('Tomaten')).toEqual(['Tomate']);
		expect(ruleTerms('Gelbe Rüben')).toEqual(['Karotten']);
		expect(ruleTerms('Zahnseide')).toEqual([]);
		expect(ruleTerms('')).toEqual([]);
	});
});

describe('Begriffe prüfen und von Hand', () => {
	it('sauber, kurz, mit Buchstaben', () => {
		expect(cleanTerm('  „Taschen\u0000tücher“ ')).toBe('Taschen tücher');
		expect(cleanTerm('x'.repeat(41))).toBe(null);
		expect(cleanTerm('123')).toBe(null);
		expect(cleanTerm(5)).toBe(null);
	});
	it('mit Komma, ohne Doppelte und ohne den Namen', () => {
		expect(
			parseTerms('Taschentücher, taschentücher; Tempos\nPapiertaschentücher', 'Tempos')
		).toEqual(['Taschentücher', 'Papiertaschentücher']);
		expect(parseTerms('a1, b2, c3, d4, e5', 'x')).toEqual(['a1', 'b2', 'c3', 'd4']);
		expect(parseTerms('', 'x')).toEqual([]);
	});
});

describe('Suchanfragen bei Picnic', () => {
	it('gespeicherte zuerst, dann Name, dann Regeln – höchstens drei', () => {
		expect(searchQueries('Tempos', ['Taschentücher', 'Papiertaschentücher'])).toEqual([
			'Taschentücher',
			'Papiertaschentücher',
			'Tempos'
		]);
		expect(searchQueries('Tempos', null)).toEqual(['Tempos', 'Taschentücher']);
		expect(searchQueries('Milch', [])).toEqual(['Milch']);
	});
});

describe('KI', () => {
	it('Anfrage', () => {
		expect(aliasSystem('DE')).toContain('Picnic in Deutschland');
		expect(aliasSystem('NL')).toContain('Niederländisch');
		expect(aliasSystem('XX')).toContain('Deutsch');
		expect(aliasPrompt(['Milch', 'Ein "Test"'])).toContain('["Milch","Ein \\"Test\\""]');
		expect(ALIAS_SCHEMA.required).toEqual(['items']);
	});
	it('Antwort: nur Angefragtes, saubere Begriffe', () => {
		const got = parseAliasAnswer(
			{
				items: [
					{ name: 'tempos', terms: ['Taschentücher', 'Tempos', 'Taschentücher', '', 7] },
					{ name: 'Milch', terms: [] },
					{ name: 'Rasenmäher', terms: ['Mäher'] },
					{ name: 'Tempos', terms: ['doppelt'] },
					{ name: 'Brot' },
					null
				]
			},
			['Tempos', 'Milch', 'Brot']
		);
		expect(got).toEqual(
			new Map([
				['tempos', ['Taschentücher']],
				['milch', []]
			])
		);
		expect(parseAliasAnswer({ intent: 'unknown' }, ['Milch'])).toBe(null);
		expect(parseAliasAnswer(null, ['Milch'])).toBe(null);
	});
});

describe('Andere Namen für die Angebote', () => {
	it('gespeicherte, dann Umgangsnamen – ohne Schreibweisen, höchstens zwei', () => {
		expect(offerAliases('Tempos', null)).toEqual(['Taschentücher']);
		expect(offerAliases('Tomaten', null)).toEqual([]);
		expect(offerAliases('Bio-Äpfel (süß)', null)).toEqual([]);
		expect(offerAliases('Schwammerl', ['Champignons', 'Pilze', 'Egerlinge'])).toEqual([
			'Champignons',
			'Pilze'
		]);
		expect(offerAliases('Tempos', ['Papiertaschentücher'])).toEqual([
			'Papiertaschentücher',
			'Taschentücher'
		]);
	});
});
