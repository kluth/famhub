import { describe, expect, it } from 'vitest';
import {
	contractsAnswer,
	cookPlanAnswer,
	loadAnswer,
	occasionsAnswer,
	sitterAnswer,
	taxAnswer,
	whenWords
} from './answers-more.js';
import { cookPlan } from '#lib/feast.js';

const TODAY = '2026-12-29';

describe('whenWords', () => {
	it('nennt heute, morgen, Tage und Datum', () => {
		expect(whenWords(TODAY, TODAY)).toBe('heute');
		expect(whenWords('2026-12-30', TODAY)).toBe('morgen');
		expect(whenWords('2026-12-31', TODAY)).toBe('übermorgen');
		expect(whenWords('2027-01-03', TODAY)).toBe('in 5 Tagen (3. Januar)');
		expect(whenWords('2027-03-01', TODAY)).toBe('am 1. März');
	});
});

describe('contractsAnswer', () => {
	const base = {
		amountCents: 1200,
		everyMonths: 1,
		noticeDays: 30,
		renewMonths: 12,
		cancelledAt: null
	};
	it('nennt die nächsten Kündigungsfristen und die Monatssumme', () => {
		const say = contractsAnswer(
			[
				{ ...base, name: 'Fitnessstudio', endsOn: '2027-02-28' },
				{ ...base, name: 'Handy', endsOn: '2027-06-30', amountCents: 2400 },
				{ ...base, name: 'Zeitung', endsOn: null, cancelledAt: new Date() }
			],
			TODAY
		);
		expect(say).toContain('Kündigen bis: Fitnessstudio am 29. Januar und Handy am 31. Mai.');
		expect(say).toContain('2 Verträge laufen, zusammen 36 Euro im Monat.');
		expect(say).toContain('1 ist schon gekündigt.');
	});
	it('ohne Verträge verweist es auf die App', () => {
		expect(contractsAnswer([], TODAY)).toContain('noch keine Verträge');
	});
	it('ohne Frist sagt es das', () => {
		expect(contractsAnswer([{ ...base, name: 'Strom', endsOn: null }], TODAY)).toContain(
			'keine Kündigungsfrist'
		);
	});
});

describe('taxAnswer', () => {
	it('zählt Belege und nennt, was fehlt', () => {
		expect(taxAnswer(2026, ['wage', 'health'], 3, '2027-07-31', TODAY)).toBe(
			'Steuer-Mappe 2026: 3 Belege. Es fehlt noch: Lohnsteuerbescheinigung und Krankheitskosten. Abgabe bis 31. Juli.'
		);
		expect(taxAnswer(2026, [], 1, '2027-07-31', '2027-08-01')).toBe(
			'Steuer-Mappe 2026: 1 Beleg. Es fehlt nichts mehr.'
		);
	});
});

describe('sitterAnswer', () => {
	it('fasst Stunden, Betrag und Offenes je Babysitter zusammen', () => {
		expect(
			sitterAnswer(
				[
					{ name: 'Jule', shifts: 2, minutes: 300, cents: 6000, openCents: 2400 },
					{ name: 'Tom', shifts: 1, minutes: 120, cents: 2400, openCents: 0 }
				],
				'Dezember'
			)
		).toBe(
			'Im Dezember: Jule 5 Std. für 60 Euro, offen 24 Euro; Tom 2 Std. für 24 Euro, alles bezahlt.'
		);
		expect(sitterAnswer([], 'Dezember')).toContain('niemand');
	});
});

describe('occasionsAnswer', () => {
	it('nennt die nächsten Einladungen mit Zusage und Geschenk', () => {
		const say = occasionsAnswer(
			[
				{
					person: 'Mila',
					title: '7. Geburtstag',
					date: '2027-01-02',
					rsvp: 'open',
					gift: 'Puzzle',
					giftDone: false
				},
				{
					person: 'Paul',
					title: 'Taufe',
					date: '2027-01-05',
					rsvp: 'no',
					gift: null,
					giftDone: false
				},
				{
					person: 'Oma Gerda',
					title: '80. Geburtstag',
					date: '2026-12-30',
					rsvp: 'yes',
					gift: null,
					giftDone: true
				}
			],
			TODAY
		);
		expect(say).toBe(
			'Morgen 80. Geburtstag von Oma Gerda. In 4 Tagen (2. Januar) 7. Geburtstag von Mila – noch zusagen, Geschenk: Puzzle.'
		);
		expect(occasionsAnswer([], TODAY)).toContain('keine Einladung');
	});
});

describe('loadAnswer', () => {
	it('zählt je Elternteil und schlägt eine Übergabe vor', () => {
		const p = (name: string, total: number) => ({
			id: name,
			name,
			events: total,
			rides: 0,
			dues: 0,
			total,
			share: 0
		});
		expect(
			loadAnswer({
				parents: [p('Mama', 9), p('Papa', 2)],
				total: 11,
				heavy: 'Mama',
				handover: [{ day: '2026-12-30', label: 'Ben abholen', to: 'Papa' }]
			})
		).toBe(
			'Die nächsten 7 Tage: Mama 9 Sachen und Papa 2 Sachen. Mama trägt gerade deutlich mehr. Vorschlag: Papa übernimmt Ben abholen.'
		);
		expect(
			loadAnswer({ parents: [p('Mama', 1), p('Papa', 1)], total: 2, heavy: null, handover: [] })
		).toContain('gut verteilt');
	});
});

describe('cookPlanAnswer', () => {
	const steps = cookPlan([
		{
			id: '1',
			course: 'Hauptgang',
			dish: 'Gans',
			contains: [],
			readyAt: '18:00',
			cookMinutes: 240,
			ovenMinutes: 180,
			ovenTemp: 160
		},
		{
			id: '2',
			course: 'Dessert',
			dish: 'Pudding',
			contains: [],
			readyAt: '19:30',
			cookMinutes: 1440,
			ovenMinutes: null,
			ovenTemp: null
		}
	]).steps;
	it('liest die Schritte mit Uhrzeit vor, Vortag eingeschlossen', () => {
		const say = cookPlanAnswer('Weihnachtsessen', '2027-01-02', TODAY, steps);
		expect(say).toContain('Weihnachtsessen in 4 Tagen (2. Januar):');
		expect(say).toContain('am Vortag um 19 Uhr 30 Pudding anfangen');
		expect(say).toContain('um 14 Uhr Gans anfangen');
		expect(say).toContain('um 15 Uhr Gans in den Ofen bei 160°');
		expect(say).toContain('1 weitere Schritte');
	});
	it('am Festtag nur, was noch kommt', () => {
		const say = cookPlanAnswer('Weihnachtsessen', TODAY, TODAY, steps, 16 * 60);
		expect(say).toBe(
			'Weihnachtsessen heute: um 18 Uhr Gans servieren, um 19 Uhr 30 Pudding servieren.'
		);
		expect(cookPlanAnswer('Fest', TODAY, TODAY, [], 0)).toContain('noch keinen Garplan');
	});
});
