import { describe, expect, it } from 'vitest';
import { chatAnswer, chatDate, chatItems, chatTimes, splitChat } from './chat';
import { parseLetterAnswer } from './letters';

// Montag, 8. März 2027
const TODAY = '2027-03-08';
const kids = ['Lina', 'Ben'];
const people = [
	{ id: 'lina', displayName: 'Lina' },
	{ id: 'ben', displayName: 'Ben' }
];

describe('Chat zerlegen', () => {
	it('liest WhatsApp-Kopfzeilen von Android und iPhone', () => {
		const msgs = splitChat(
			[
				'05.03.27, 14:05 - Frau Klein: Liebe Eltern,',
				'am Freitag ist Wandertag.',
				'[06.03.27, 09:12:44] Tom (Elternvertreter): Danke!',
				'<Medien ausgeschlossen>',
				'ohne Kopf'
			].join('\n'),
			TODAY
		);
		expect(msgs).toEqual([
			{ day: '2027-03-05', sender: 'Frau Klein', text: 'Liebe Eltern,\nam Freitag ist Wandertag.' },
			{ day: '2027-03-06', sender: 'Tom (Elternvertreter)', text: 'Danke!\nohne Kopf' }
		]);
		expect(splitChat('Morgen Turnbeutel!', TODAY)).toEqual([
			{ day: TODAY, sender: null, text: 'Morgen Turnbeutel!' }
		]);
	});
	it('erkennt Tage relativ zur Nachricht', () => {
		expect(chatDate('am 12.3. ist Fotograf', TODAY)).toBe('2027-03-12');
		expect(chatDate('am 2.1. geht es weiter', TODAY)).toBe('2028-01-02');
		expect(chatDate('am 12.03.2027', TODAY)).toBe('2027-03-12');
		expect(chatDate('am 15. April', TODAY)).toBe('2027-04-15');
		expect(chatDate('morgen bitte', '2027-03-05')).toBe('2027-03-06');
		expect(chatDate('am Freitag', TODAY)).toBe('2027-03-12');
		expect(chatDate('am Montag', TODAY)).toBe('2027-03-15');
		expect(chatDate('nächste Woche Mittwoch', TODAY)).toBe('2027-03-17');
		expect(chatDate('morgens früh', TODAY)).toBeNull();
		expect(chatDate('irgendwann', TODAY)).toBeNull();
	});
	it('findet Uhrzeiten ohne Datum und Geld', () => {
		expect(chatTimes('am 12.3. um 15 Uhr')).toEqual(['15:00']);
		expect(chatTimes('von 15 bis 17 Uhr')).toEqual(['15:00', '17:00']);
		expect(chatTimes('Beginn 19:30')).toEqual(['19:30']);
		expect(chatTimes('5 € mitgeben')).toEqual([]);
	});
	it('zerlegt Mitbringsel', () => {
		expect(chatItems('Bitte morgen Turnbeutel und Brotdose mitgeben!')).toEqual([
			'Turnbeutel',
			'Brotdose'
		]);
		expect(chatItems('Denkt an Gummistiefel, Matschhose')).toEqual(['Gummistiefel', 'Matschhose']);
	});
});

describe('Chat auswerten', () => {
	const chat = [
		'05.03.27, 14:05 - Frau Klein: Liebe Eltern, am Freitag ist Wandertag. Bitte Rucksack und Regenjacke mitgeben!',
		'05.03.27, 14:06 - Frau Klein: Außerdem bitte 5 € für den Eintritt mitgeben.',
		'05.03.27, 18:20 - Tom: Morgen endet der Unterricht schon um 11:30 wegen Konferenz.',
		'06.03.27, 08:00 - Tom: Bitte 12 € für die Klassenkasse überweisen bis 20.3.',
		'06.03.27, 08:01 - Frau Klein: Elternabend am 18.3. um 19:30 Uhr in Raum 12.',
		'06.03.27, 08:02 - Frau Klein: Den Abschnitt bitte bis Freitag unterschrieben abgeben.',
		'06.03.27, 08:03 - Frau Klein: Für den Kunstunterricht bitte 2 Hefte A4 und einen Klebestift kaufen.'
	].join('\n');
	it('liefert Vorschläge wie der Elternbrief', () => {
		const answer = chatAnswer(chat, TODAY, kids);
		expect(answer.events).toEqual([
			{ title: 'Wandertag', date: '2027-03-12', start: null, end: null, child: null },
			{ title: 'Elternabend', date: '2027-03-18', start: '19:30', end: null, child: null }
		]);
		expect(answer.items.map((i) => i.item)).toEqual(['Rucksack', 'Regenjacke', '5 € für Eintritt']);
		expect(answer.items.every((i) => i.date === '2027-03-12')).toBe(true);
		expect(answer.specials).toEqual([
			{ title: 'Früher Schluss um 11:30', date: '2027-03-06', end: '11:30', child: null }
		]);
		expect(answer.bills).toEqual([{ payee: 'Klassenkasse', amount: 12, due: '2027-03-20' }]);
		expect(answer.deadlines.map((d) => d.date)).toEqual(['2027-03-12']);
		expect(answer.shopping.map((s) => s.item)).toEqual(['2 Hefte A4', 'Klebestift']);
		expect(answer.sensitive).toBe(false);

		// Die strenge Prüfung lässt den Sondertag in der Vergangenheit weg
		const result = parseLetterAnswer(
			answer,
			people,
			TODAY,
			(
				(n) => () =>
					`p${n++}`
			)(0)
		)!;
		expect(result.proposals.map((p) => p.kind)).toEqual([
			'event',
			'event',
			'pack',
			'pack',
			'pack',
			'deadline',
			'bill',
			'buy',
			'buy'
		]);
	});
	it('erkennt Kinder, Schließtage und Vertrauliches', () => {
		const a = chatAnswer(
			'Bei Ben ist morgen nach der 4. Stunde Schluss. Freitag ist die Kita geschlossen. In der Klasse gibt es Läuse.',
			TODAY,
			kids
		);
		expect(a.specials).toEqual([
			{ title: 'Früher Schluss um 11:20', date: '2027-03-09', end: '11:20', child: 'Ben' },
			{ title: 'Freitag ist die Kita geschlossen.', date: '2027-03-12', end: null, child: null }
		]);
		expect(a.sensitive).toBe(true);
		expect(chatAnswer('Hallo zusammen, wie geht es?', TODAY, kids).summary).toMatch(
			/keinen Termin/
		);
	});
});

describe('Chat ohne Datumskopf', () => {
	it('erkennt „Name: Text“ als eigene Nachricht', () => {
		expect(splitChat('Frau Klein: Morgen Turnbeutel\nTom: Danke', TODAY)).toEqual([
			{ day: TODAY, sender: 'Frau Klein', text: 'Morgen Turnbeutel' },
			{ day: TODAY, sender: 'Tom', text: 'Danke' }
		]);
		const a = chatAnswer(
			'Frau Klein: Für Kunst bitte 2 Hefte A4 und einen Klebestift kaufen.',
			TODAY,
			kids
		);
		expect(a.shopping.map((s) => s.item)).toEqual(['2 Hefte A4', 'Klebestift']);
	});
});
