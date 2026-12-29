import { describe, expect, it } from 'vitest';
import { LETTER_SCHEMA, letterPrompt, matchMember, packIcon, parseLetterAnswer } from './letters';

const TODAY = '2026-12-22';
const people = [
	{ id: 'lina', displayName: 'Lina' },
	{ id: 'mats', displayName: 'Mats Müller' },
	{ id: 'joe', displayName: 'Jö' }
];
let n = 0;
const id = () => `p${++n}`;

describe('Elternbrief', () => {
	it('fragt mit Datum und Kindern', () => {
		expect(letterPrompt(TODAY, 'Dienstag', ['Lina', 'Mats'])).toBe(
			'Heute ist Dienstag, der 2026-12-22.\nKinder der Familie: Lina, Mats.\nLies den Brief auf den Bildern bzw. im Dokument.'
		);
		expect(letterPrompt(TODAY, 'Dienstag', [])).toContain('keine Kinder');
		expect(LETTER_SCHEMA.required).toContain('deadlines');
	});

	it('ordnet Namen zu', () => {
		expect(matchMember('lina', people)).toBe('lina');
		expect(matchMember(' LINA ', people)).toBe('lina');
		expect(matchMember('Mats', people)).toBe('mats');
		// Umlaute zählen wie ihre Umschreibung
		expect(matchMember('Joe', people)).toBe('joe');
		expect(matchMember('Jo', people)).toBe(null);
		expect(matchMember('Jö', people)).toBe('joe');
		expect(matchMember('', people)).toBe(null);
		expect(matchMember(null, people)).toBe(null);
		expect(matchMember('Lina', [...people, { id: 'lina2', displayName: 'Lina' }])).toBe(null);
	});

	it('prüft die Antwort streng', () => {
		n = 0;
		const result = parseLetterAnswer(
			{
				readable: true,
				title: '  Ausflug   in den Zoo ',
				summary: 'Am Freitag geht es in den Zoo.',
				events: [
					{ title: 'Zooausflug', date: '2027-01-15', start: '8.15', end: '13:00', child: 'Lina' },
					{ title: 'Elternabend', date: '2027-01-12', start: '19:30', end: '19:00', child: null },
					{ title: 'Vorbei', date: '2026-12-01', start: null, end: null, child: null },
					{ title: 'Kaputt', date: '2027-02-30', start: null, end: null, child: null },
					{ title: '', date: '2027-01-15', start: null, end: null, child: null },
					{ title: 'Zu weit', date: '2029-01-15', start: null, end: null, child: null },
					{ title: 'Uhr falsch', date: '2027-01-16', start: '25:00', end: '26:00', child: null },
					'Müll'
				],
				items: [
					{ item: '5 € Eintritt', date: '2027-01-15', child: 'lina' },
					{ item: '5 € Eintritt', date: '2027-01-15', child: 'lina' },
					{ item: 'Brotdose', date: 'Freitag', child: null }
				],
				deadlines: [{ title: 'Abschnitt unterschreiben', date: '2027-01-08', child: 'Mats' }]
			},
			people,
			TODAY,
			id
		);
		expect(result).toEqual({
			sensitive: false,
			title: 'Ausflug in den Zoo',
			summary: 'Am Freitag geht es in den Zoo.',
			proposals: [
				{
					id: 'p1',
					kind: 'event',
					title: 'Zooausflug',
					date: '2027-01-15',
					start: '08:15',
					end: '13:00',
					memberId: 'lina'
				},
				{
					id: 'p2',
					kind: 'event',
					title: 'Elternabend',
					date: '2027-01-12',
					start: '19:30',
					end: null,
					memberId: null
				},
				{
					id: 'p3',
					kind: 'event',
					title: 'Uhr falsch',
					date: '2027-01-16',
					start: null,
					end: null,
					memberId: null
				},
				{ id: 'p4', kind: 'pack', title: '5 € Eintritt', date: '2027-01-15', memberId: 'lina' },
				{ id: 'p5', kind: 'pack', title: '5 € Eintritt', date: '2027-01-15', memberId: 'lina' },
				{
					id: 'p6',
					kind: 'deadline',
					title: 'Abschnitt unterschreiben',
					date: '2027-01-08',
					memberId: 'mats'
				}
			].filter((p) => p.id !== 'p5')
		});
	});

	it('Rechnungen: Betrag in Cent, ohne Fälligkeit zwei Wochen, Unsinn fällt weg', () => {
		n = 0;
		const result = parseLetterAnswer(
			{
				readable: true,
				title: 'Stadtwerke',
				summary: 'Jahresabrechnung Strom.',
				events: [],
				items: [],
				deadlines: [],
				specials: [],
				bills: [
					{ payee: 'Stadtwerke', amount: 89.5, due: '2027-01-15' },
					{ payee: 'Kita Sonnenschein', amount: 210, due: null },
					{ payee: 'Nichts', amount: 0, due: null },
					{ payee: '', amount: 12, due: null },
					{ payee: 'Riesig', amount: 5_000_000, due: null },
					{ payee: 'Vorbei', amount: 10, due: '2026-12-01' }
				]
			},
			people,
			TODAY,
			id
		);
		expect(result?.proposals).toEqual([
			{
				id: 'p1',
				kind: 'bill',
				title: 'Stadtwerke',
				date: '2027-01-15',
				amountCents: 8950,
				memberId: null
			},
			{
				id: 'p2',
				kind: 'bill',
				title: 'Kita Sonnenschein',
				date: '2027-01-05',
				amountCents: 21000,
				memberId: null
			}
		]);
		expect(LETTER_SCHEMA.required).toContain('bills');
	});

	it('Sondertage: früher Schluss und Schließtag', () => {
		n = 0;
		const result = parseLetterAnswer(
			{
				readable: true,
				title: 'Zeugnistag',
				summary: 'Am Freitag ist um 11:30 Schluss, am Montag danach pädagogischer Tag.',
				events: [],
				items: [],
				deadlines: [],
				specials: [
					{
						title: 'Zeugnisse – Schluss nach der 4.',
						date: '2027-01-29',
						end: '11.30',
						child: 'Lina'
					},
					{ title: 'Pädagogischer Tag', date: '2027-02-01', end: null, child: null },
					{ title: 'Vorbei', date: '2026-12-01', end: '11:00', child: null }
				]
			},
			people,
			TODAY,
			id
		);
		expect(result?.proposals).toEqual([
			{
				id: 'p1',
				kind: 'special',
				title: 'Zeugnisse – Schluss nach der 4.',
				date: '2027-01-29',
				end: '11:30',
				memberId: 'lina'
			},
			{
				id: 'p2',
				kind: 'special',
				title: 'Pädagogischer Tag',
				date: '2027-02-01',
				end: null,
				memberId: null
			}
		]);
	});

	it('erkennt, wenn nichts Brauchbares drin ist', () => {
		expect(parseLetterAnswer(null, people, TODAY, id)).toBe(null);
		expect(parseLetterAnswer('x', people, TODAY, id)).toBe(null);
		expect(
			parseLetterAnswer(
				{ readable: false, title: 'X', summary: 'Y', events: [], items: [], deadlines: [] },
				people,
				TODAY,
				id
			)
		).toBe(null);
		expect(
			parseLetterAnswer(
				{ readable: true, title: '', summary: '', events: [], items: [], deadlines: [] },
				people,
				TODAY,
				id
			)
		).toBe(null);
		// Nur eine Zusammenfassung ist auch etwas
		expect(
			parseLetterAnswer(
				{ readable: true, title: '', summary: 'Hitzefrei ab 11 Uhr möglich.' },
				people,
				TODAY,
				id
			)
		).toEqual({
			title: 'Elternbrief',
			summary: 'Hitzefrei ab 11 Uhr möglich.',
			proposals: [],
			sensitive: false
		});
	});

	it('begrenzt die Zahl der Vorschläge', () => {
		const events = Array.from({ length: 30 }, (_, i) => ({
			title: `Termin ${i}`,
			date: '2027-01-15',
			start: null,
			end: null,
			child: null
		}));
		expect(
			parseLetterAnswer({ title: 'T', summary: 'S', events }, people, TODAY, id)?.proposals
		).toHaveLength(20);
	});

	it('rät ein Bild für Mitbringsel', () => {
		expect(packIcon('5 € Ausflugsgeld')).toBe('💶');
		expect(packIcon('Turnbeutel')).toBe('👟');
		expect(packIcon('Badesachen')).toBe('🩱');
		expect(packIcon('Gesundes Frühstück')).toBe('🥪');
		expect(packIcon('Trinkflasche')).toBe('🧃');
		expect(packIcon('Gummistiefel und Matschhose')).toBe('🥾');
		expect(packIcon('Unterschriebener Abschnitt')).toBe('📝');
		expect(packIcon('Kuscheltier')).toBe('🧸');
		expect(packIcon('Wechselkleidung')).toBe('👕');
		expect(packIcon('Laterne')).toBe('🎒');
	});
});
