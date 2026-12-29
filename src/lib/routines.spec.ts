import { describe, expect, it } from 'vitest';
import {
	conflictsAnswer,
	driversAnswer,
	matchRoutine,
	parsePhrases,
	parseStep,
	phraseMatches,
	readSteps,
	runInGroups,
	stepGroups,
	stepSummary,
	templateByKey,
	TEMPLATES
} from './routines.js';

const TZ = 'Europe/Berlin';
const at = (hhmm: string) => new Date(`2026-12-29T${hhmm}:00+01:00`);

describe('parseStep', () => {
	it('prüft je Baustein die nötigen Angaben', () => {
		expect(parseStep({ kind: 'say', text: '  Los  geht’s ' })).toEqual({
			kind: 'say',
			text: 'Los geht’s'
		});
		expect(parseStep({ kind: 'say', text: '' })).toBe('Bitte einen Text eingeben.');
		expect(
			parseStep({ kind: 'checklist', text: 'Schnell', items: 'Zähne\nAnziehen, Ranzen\n\n' })
		).toEqual({
			kind: 'checklist',
			text: 'Schnell',
			items: ['Zähne', 'Anziehen', 'Ranzen']
		});
		expect(parseStep({ kind: 'checklist', text: 'Leer', items: '' })).toContain('mindestens');
		expect(parseStep({ kind: 'drivers' })).toEqual({ kind: 'drivers', minutes: 120 });
		expect(parseStep({ kind: 'conflicts', minutes: '90' })).toEqual({
			kind: 'conflicts',
			minutes: 90
		});
		expect(parseStep({ kind: 'show', page: '/kiosk/ampel' })).toEqual({
			kind: 'show',
			page: '/kiosk/ampel'
		});
		expect(parseStep({ kind: 'show', page: '/app/settings' })).toBe('Bitte eine Seite wählen.');
		expect(parseStep({ kind: 'timer', minutes: '0' })).toContain('1 bis 180');
		expect(parseStep({ kind: 'timer', minutes: '5' })).toEqual({
			kind: 'timer',
			minutes: 5,
			text: 'Timer'
		});
		expect(parseStep({ kind: 'hack' })).toBe('Bitte einen Baustein wählen.');
	});
	it('liest gespeicherte Bausteine und lässt Kaputtes weg', () => {
		expect(
			readSteps([
				{ kind: 'say', text: 'Hallo' },
				{ kind: 'show', page: 'x' },
				null,
				'x',
				{ kind: 'drivers', minutes: 30 }
			])
		).toEqual([
			{ kind: 'say', text: 'Hallo' },
			{ kind: 'drivers', minutes: 30 }
		]);
		expect(readSteps('kaputt')).toEqual([]);
	});
	it('jede Vorlage ist gültig und beschreibbar', () => {
		for (const t of TEMPLATES) {
			expect(readSteps(t.steps)).toEqual(t.steps);
			for (const s of t.steps) expect(stepSummary(s).length).toBeGreaterThan(5);
		}
		expect(templateByKey('oversleep')?.name).toBe('Wir haben verschlafen');
		expect(templateByKey('nix')).toBeNull();
	});
});

describe('gleichzeitig ausführen', () => {
	it('merkt sich „gleichzeitig mit dem davor“ und liest es wieder', () => {
		expect(parseStep({ kind: 'say', text: 'Los', together: 'on' })).toEqual({
			kind: 'say',
			text: 'Los',
			together: true
		});
		expect(parseStep({ kind: 'say', text: 'Los', together: '' })).toEqual({
			kind: 'say',
			text: 'Los'
		});
		expect(parseStep({ kind: 'say', text: '', together: 'on' })).toBe('Bitte einen Text eingeben.');
		expect(
			readSteps([
				{ kind: 'drivers', minutes: 30, together: true },
				{ kind: 'say', text: 'x', together: 'ja' }
			])
		).toEqual([
			{ kind: 'drivers', minutes: 30, together: true },
			{ kind: 'say', text: 'x' }
		]);
	});
	it('bildet Gruppen; der erste Baustein beginnt immer eine', () => {
		expect(stepGroups([])).toEqual([]);
		expect(
			stepGroups([{ together: true }, {}, { together: true }, { together: true }, {}])
		).toEqual([[0], [1, 2, 3], [4]]);
	});
	it('Gruppen laufen nacheinander, innen gleichzeitig; Ergebnisse in Listen-Reihenfolge', async () => {
		const log: string[] = [];
		const open: Record<string, () => void> = {};
		const steps = [{ id: 'a' }, { id: 'b' }, { id: 'c', together: true }, { id: 'd' }];
		const done = runInGroups(steps, (s) => {
			log.push(`start ${s.id}`);
			return new Promise<string>((resolve) => {
				open[s.id] = () => {
					log.push(`end ${s.id}`);
					resolve(s.id.toUpperCase());
				};
			});
		});
		const tick = () => new Promise((r) => setTimeout(r, 0));
		await tick();
		expect(log).toEqual(['start a']);
		open.a();
		await tick();
		// b und c laufen zugleich los, d wartet
		expect(log).toEqual(['start a', 'end a', 'start b', 'start c']);
		open.c();
		await tick();
		expect(log).not.toContain('start d');
		open.b();
		await tick();
		expect(log.at(-1)).toBe('start d');
		open.d();
		expect(await done).toEqual(['A', 'B', 'C', 'D']);
	});
});

describe('Auslöse-Sätze', () => {
	it('trennt Zeilen und Kommas, ohne Doppelte und Satzzeichen', () => {
		expect(parsePhrases('Wir haben verschlafen!\nwir haben verschlafen, Zu spät')).toEqual([
			'Wir haben verschlafen',
			'Zu spät'
		]);
	});
	it('alle Wörter in Reihenfolge, auch mit Füllwörtern dazwischen', () => {
		expect(phraseMatches('Wir haben verschlafen', 'Hilfe, wir haben total verschlafen!')).toBe(
			true
		);
		expect(phraseMatches('Wir haben verschlafen', 'Verschlafen haben wir')).toBe(false);
		expect(phraseMatches('Zu spät', 'Wir sind zu spät dran')).toBe(true);
		expect(phraseMatches('Notfall', 'Notfall!')).toBe(true);
		expect(phraseMatches('Notfall', 'Notfall-Nummer von Oma')).toBe(false);
		expect(phraseMatches('', 'irgendwas')).toBe(false);
	});
	it('wählt die Routine mit dem längsten Auslöser, nur eingeschaltete', () => {
		const list = [
			{ id: '1', name: 'Kurz', phrases: ['zu spät'], enabled: true },
			{ id: '2', name: 'Lang', phrases: ['wir sind zu spät'], enabled: true },
			{ id: '3', name: 'Aus', phrases: ['wir sind viel zu spät'], enabled: false }
		];
		expect(matchRoutine(list, 'Wir sind viel zu spät')?.id).toBe('2');
		expect(matchRoutine(list, 'Kurz')?.id).toBe('1');
		expect(matchRoutine(list, 'Guten Morgen')).toBeNull();
	});
});

describe('Wer kann fahren? / Konflikte', () => {
	const ev = (title: string, from: string, to: string, ids: string[]) => ({
		title,
		startAt: at(from),
		endAt: at(to),
		allDay: false,
		memberIds: ids
	});
	const adults = [
		{ id: 'm', name: 'Mama', away: null },
		{ id: 'p', name: 'Papa', away: null },
		{ id: 'o', name: 'Oma', away: 'krank' }
	];
	it('nennt, wer frei ist, und warum die anderen nicht', () => {
		expect(
			driversAnswer(adults, [ev('Zahnarzt', '07:30', '08:30', ['m'])], at('07:10'), 60, TZ)
		).toBe('Fahren kann Papa. Mama hat um 7:30 Uhr Zahnarzt. Oma ist krank.');
		expect(driversAnswer(adults.slice(0, 2), [], at('07:10'), 60, TZ)).toBe(
			'Fahren kann Mama oder Papa.'
		);
		expect(
			driversAnswer([adults[0]], [ev('Meeting', '07:00', '09:00', ['m'])], at('07:10'), 60, TZ)
		).toContain('niemand');
		expect(driversAnswer([], [], at('07:10'), 60, TZ)).toContain('kein Erwachsener');
	});
	it('liest die nächsten Termine und warnt bei Überschneidung', () => {
		const names = { m: 'Mama', b: 'Ben' };
		expect(
			conflictsAnswer(
				[
					ev('Kita', '08:00', '12:00', ['b']),
					ev('Zahnarzt', '09:00', '10:00', ['b', 'm']),
					ev('Später', '15:00', '16:00', ['m'])
				],
				names,
				at('07:10'),
				180,
				TZ
			)
		).toBe(
			'Gleich: 8 Uhr Kita, 9 Uhr Zahnarzt. Achtung, Konflikt! Ben: Kita und Zahnarzt überschneiden sich.'
		);
		expect(conflictsAnswer([], names, at('07:10'), 180, TZ)).toContain('kein Termin');
	});
});
