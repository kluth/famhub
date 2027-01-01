import { describe, expect, it } from 'vitest';
import {
	altPrompt,
	cleanAlt,
	commandById,
	commandsFor,
	COMMANDS,
	matchCommand,
	paramsFromAi,
	parseAltAnswer,
	spokenDate
} from './commands';
import { tokenize } from './text';

// Dienstag
const today = '2026-12-29';
const members = [
	{ id: 'ben', name: 'Ben' },
	{ id: 'lina', name: 'Lina', alias: 'Lini' },
	{ id: 'mama', name: 'Mama' }
];
const match = (
	text: string,
	extra: Parameters<typeof matchCommand>[1] extends infer O ? Partial<O> : never = {}
) => matchCommand(tokenize(text), { today, members, ...extra });

describe('Befehlsregister', () => {
	it('hat eindeutige Kennungen, Beispiele und Auslöse-Sätze', () => {
		const ids = COMMANDS.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const c of COMMANDS) {
			expect(c.phrases.length).toBeGreaterThan(0);
			expect(c.example.length).toBeGreaterThan(5);
		}
	});

	it('jedes Beispiel wird als eigener Befehl erkannt', () => {
		for (const c of COMMANDS) {
			expect(match(c.example)?.id, c.example).toBe(c.id);
		}
		// Unter den Mutationstests (instrumentiert) dauert die Schleife über alle Befehle länger
	}, 60_000);
});

describe('gesprochene Daten', () => {
	const day = (t: string) => spokenDate(tokenize(t), today)?.day ?? null;
	it('versteht relative Tage, Wochentage und Daten', () => {
		expect(day('heute')).toBe('2026-12-29');
		expect(day('morgen')).toBe('2026-12-30');
		expect(day('am Freitag')).toBe('2027-01-01');
		expect(day('nächsten Dienstag')).toBe('2027-01-05');
		expect(day('in 3 Tagen')).toBe('2027-01-01');
		expect(day('in zwei Wochen')).toBe('2027-01-12');
		expect(day('nächste Woche')).toBe('2027-01-04');
		expect(day('bis 15. März')).toBe('2027-03-15');
		expect(day('am ersten Mai')).toBe('2027-05-01');
		expect(day('am 31.12.')).toBe('2026-12-31');
		expect(day('Reisepass')).toBe(null);
	});
});

const str = (v: unknown) => (typeof v === 'string' ? v : '');

describe('Erkennung mit Parametern', () => {
	it('Frist mit Inhalt, Datum und Person', () => {
		expect(match('Neue Frist für Lina: Reisepass verlängern bis 15. März')).toEqual({
			id: 'deadline.add',
			params: { text: 'Reisepass verlängern', day: '2027-03-15', member: 'lina' },
			missing: [],
			score: 2
		});
	});

	it('Termin verschieben mit Tag und Uhrzeit', () => {
		const m = match('Verschieb den Zahnarzt auf Freitag um 10 Uhr');
		expect(m?.id).toBe('event.move');
		expect(m?.params).toEqual({ text: 'Zahnarzt', day: '2027-01-01', time: '10:00' });
	});

	it('Punkte mit Abzug und Grund', () => {
		expect(match('Zieh Ben 3 Punkte ab wegen Streit')?.params).toEqual({
			member: 'ben',
			number: -3,
			text: 'Wegen Streit'
		});
		expect(match('Gib Lini 5 Punkte')?.params).toEqual({ member: 'lina', number: 5 });
	});

	it('zusammengesetzte Wörter bleiben Inhalt', () => {
		expect(match('Ben schreibt am Freitag eine Mathearbeit')?.params).toEqual({
			text: 'Mathearbeit',
			day: '2027-01-01',
			member: 'ben'
		});
	});

	it('fehlende Pflichtangaben', () => {
		expect(match('Neue Frist')?.missing).toEqual(['text', 'day']);
		expect(match('Schreib an die Pinnwand')?.missing).toEqual(['text']);
	});

	it('Alternativwörter und abgeschaltete Befehle', () => {
		expect(match('Termin canceln Zahnarzt')).toBe(null);
		expect(
			match('Termin canceln Zahnarzt', { aliases: { 'event.delete': ['termin canceln'] } })?.id
		).toBe('event.delete');
		expect(match('Schreib an die Pinnwand: Hallo', { disabled: new Set(['board.post']) })).toBe(
			null
		);
	});

	it('längere Auslöse-Sätze gewinnen', () => {
		expect(match('Räum die Einkaufsliste auf')?.id).toBe('shopping.clear');
		expect(match('Hak Milch ab')?.params).toEqual({ text: 'Milch' });
	});

	it('Parameter aus der KI-Antwort', () => {
		const def = commandById('event.move')!;
		expect(
			paramsFromAi(
				def,
				[
					{ name: 'text', value: 'Zahnarzt' },
					{ name: 'day', value: 'übermorgen' },
					{ name: 'time', value: '25:00' }
				],
				{ today, members }
			)
		).toEqual({ params: { text: 'Zahnarzt', day: '2026-12-31' }, missing: [] });
	});

	it('Hilfe je Bereich', () => {
		expect(commandsFor('zum Kalender').map((c) => c.id)).toEqual([
			'event.delete',
			'event.move',
			'event.where'
		]);
	});

	it('Aufgaben-Pool: vorlesen, nehmen, abgeben', () => {
		expect(match('Was ist im Aufgaben-Pool?')?.id).toBe('chore.pool');
		expect(match('Was kann ich übernehmen?')?.id).toBe('chore.pool');
		const claim = match('Ich übernehme die Wäsche');
		expect(claim?.id).toBe('chore.claim');
		expect(str(claim?.params.text)).toContain('Wäsche');
		expect(match('Staubsaugen nehme ich')?.id).toBe('chore.claim');
		expect(match('Tom übernimmt die Wäsche')?.id).toBe('chore.claim');
		const release = match('Die Wäsche mache ich doch nicht');
		expect(release?.id).toBe('chore.release');
		expect(str(release?.params.text)).toContain('Wäsche');
		// Erledigt-Meldungen bleiben, was sie sind
		expect(match('Ich habe die Wäsche gemacht')?.id).not.toBe('chore.claim');
	});

	it('Karte und „Wo ist …?“', () => {
		expect(match('zeig die Karte')?.id).toBe('go.map');
		expect(match('Wo ist der nächste Termin?')).toMatchObject({ id: 'event.where', params: {} });
		expect(match('Wo findet das Schwimmen statt?')).toMatchObject({ id: 'event.where' });
		expect(str(match('Wo findet das Schwimmen statt?')?.params.text)).toContain('Schwimmen');
		expect(match('Wie weit ist es zum nächsten Termin?')?.id).toBe('event.where');
		// Wissensfragen und „Wo ist Mama?“ bleiben, was sie sind
		expect(match('Wie weit ist der Mond?')?.id).not.toBe('event.where');
		expect(match('Wo ist Mama?')?.id).not.toBe('event.where');
		expect(match('Wo ist das Ladekabel?')?.id).not.toBe('event.where');
	});
});

describe('KI-Alternativwörter', () => {
	it('säubert und prüft die Antwort', () => {
		expect(cleanAlt('Termin canceln!')).toBe('termin canceln');
		expect(cleanAlt('Termin um 5 löschen')).toBe(null);
		expect(cleanAlt('eins zwei drei vier fünf sechs')).toBe(null);
		const answer = parseAltAnswer(
			{
				commands: [
					{
						id: 'event.delete',
						phrases: ['Termin canceln', 'termin löschen', 'fällt aus', 'fällt aus']
					},
					{ id: 'gibts.nicht', phrases: ['x y'] }
				]
			},
			['event.delete']
		);
		expect([...answer]).toEqual([['event.delete', ['termin canceln', 'fällt aus']]]);
		expect(parseAltAnswer(null, ['event.delete']).size).toBe(0);
		expect(altPrompt([commandById('event.delete')!])).toContain('event.delete: Termin löschen');
	});

	it('Abendroutine früher: mit und ohne Kind', () => {
		const opts = {
			today: '2026-12-29',
			members: [
				{ id: 'l', name: 'Lina', alias: null },
				{ id: 'b', name: 'Ben', alias: null }
			]
		};
		expect(matchCommand(tokenize('Lina ist müde, Abendroutine starten'), opts)).toMatchObject({
			id: 'evening.start',
			params: { member: 'l' },
			missing: []
		});
		expect(matchCommand(tokenize('Die Kinder sind schon müde'), opts)).toMatchObject({
			id: 'evening.start',
			params: {}
		});
	});

	it('Spieleabend per Sprache', () => {
		const opts = { today: '2027-01-02', members: [{ id: 'l', name: 'Lina', alias: null }] };
		const id = (t: string) => matchCommand(tokenize(t), opts)?.id;
		expect(id('Spieleabend starten')).toBe('party.start');
		expect(id('Lass uns spielen')).toBe('party.start');
		expect(id('Kritzel-Duell spielen')).toBe('party.play.kritzeln');
		expect(id('Blitz-Quiz starten')).toBe('party.play.quiz');
		expect(id('Wer von uns spielen')).toBe('party.play.wer');
		expect(id('Schätzmeister')).toBe('party.play.schaetzen');
		expect(id('Nächste Frage')).toBe('party.next');
		expect(id('Wer führt?')).toBe('party.score');
		expect(id('Spieleabend beenden')).toBe('party.end');
	});

	it('Morgenroutine jederzeit starten und beenden', () => {
		const opts = {
			today: '2027-01-02',
			members: [
				{ id: 'm', name: 'Mama', alias: null },
				{ id: 'l', name: 'Lina', alias: null }
			]
		};
		expect(
			matchCommand(tokenize('Morgenroutine für Lina starten, los um 15 Uhr'), opts)
		).toMatchObject({
			id: 'morning.start',
			params: { member: 'l', time: '15:00' },
			missing: []
		});
		expect(matchCommand(tokenize('Starte die Morgenroutine'), opts)).toMatchObject({
			id: 'morning.start',
			missing: []
		});
		expect(matchCommand(tokenize('Morgenroutine beenden'), opts)).toMatchObject({
			id: 'morning.stop'
		});
	});

	it('Morgen-Erinnerungen per Sprache', () => {
		const opts = {
			today: '2027-01-02',
			members: [
				{ id: 'm', name: 'Mama', alias: null },
				{ id: 'p', name: 'Papa', alias: null }
			]
		};
		const m = (t: string) => matchCommand(tokenize(t), opts);
		expect(m('Erinnere mich morgen früh an den Zahnarzttermin')).toMatchObject({
			id: 'morning.note.add',
			params: { day: '2027-01-03' },
			missing: []
		});
		expect(String(m('Erinnere mich morgen früh an den Zahnarzttermin')?.params.text)).toMatch(
			/Zahnarzttermin/
		);
		expect(m('Erinnere Papa morgen früh daran, den Müll rauszubringen')).toMatchObject({
			id: 'morning.note.add',
			params: { member: 'p', day: '2027-01-03' }
		});
		expect(m('Morgenerinnerung: Fenster schließen')?.id).toBe('morning.note.add');
		expect(m('Was soll ich heute nicht vergessen?')?.id).toBe('morning.note.list');
		expect(m('Erinnerung Arzt anrufen erledigt')).toMatchObject({
			id: 'morning.note.done',
			params: { text: 'Arzt anrufen' }
		});
	});

	it('Leise-Modus und leise rufen', () => {
		const opts = {
			today: '2026-12-29',
			members: [
				{ id: 'm', name: 'Mama', alias: null },
				{ id: 'l', name: 'Lina', alias: null }
			]
		};
		const m = (t: string) => matchCommand(tokenize(t), opts);
		expect(m('Ich bin im Call bis 10 Uhr')).toMatchObject({
			id: 'quiet.start',
			params: { time: '10:00' }
		});
		expect(m('Ich bin für 45 Minuten im Meeting')).toMatchObject({
			id: 'quiet.start',
			params: { number: 45 }
		});
		expect(m('Leise Modus aus')?.id).toBe('quiet.stop');
		expect(m('Leise-Modus bis 11 Uhr')?.id).toBe('quiet.start');
		expect(m('Der Call ist vorbei')?.id).toBe('quiet.stop');
		expect(m('Mama, kannst du kommen?')).toMatchObject({
			id: 'call.parent',
			params: { member: 'm' }
		});
		expect(m('Ich kann nicht schlafen')).toMatchObject({ id: 'call.parent', params: {} });
	});

	it('ein schwaches Wort allein löst nichts aus', () => {
		expect(
			matchCommand(tokenize('Die Karre muss bis Ende November weg vom Versicherer'), {
				today: '2026-12-29',
				members: []
			})
		).toBeNull();
	});
});
