import { describe, expect, it } from 'vitest';
import {
	addNote,
	addQuestion,
	parseCosts,
	pickEvent,
	questionsSpeech,
	resultMessage,
	schoolFileSpeech,
	schoolYear
} from './prep';

describe('Schuljahres-Akte (P21b)', () => {
	it('kennt das Schuljahr ab August', () => {
		expect(schoolYear('2026-12-29')).toBe('2026/27');
		expect(schoolYear('2027-07-31')).toBe('2026/27');
		expect(schoolYear('2027-08-01')).toBe('2027/28');
		expect(schoolYear('2099-09-01')).toBe('2099/00');
	});
	it('rechnet Kosten zusammen', () => {
		const c = parseCosts('Klassenkasse 20 €\nKopiergeld: 7,50\nWandertag – 5 EUR\nnur Text\n12');
		expect(c.lines).toEqual([
			{ title: 'Klassenkasse', cents: 2000 },
			{ title: 'Kopiergeld', cents: 750 },
			{ title: 'Wandertag', cents: 500 }
		]);
		expect(c.totalCents).toBe(3250);
		expect(parseCosts('').totalCents).toBe(0);
	});
	it('hängt datierte Notizen oben an', () => {
		expect(addNote('', ' Klassenfahrt  im Mai ', '2026-12-29')).toBe('29.12.: Klassenfahrt im Mai');
		expect(addNote('29.12.: alt', 'neu', '2027-01-05')).toBe('5.1.: neu\n29.12.: alt');
		expect(addNote('alt', '   ', '2027-01-05')).toBe('alt');
		expect(addNote('x'.repeat(4000), 'neu', '2027-01-05')).toHaveLength(4000);
	});
	it('liest die Akte vor', () => {
		expect(schoolFileSpeech('Lina', null)).toBe(
			'Für Lina gibt es dieses Schuljahr noch keine Schulakte.'
		);
		expect(
			schoolFileSpeech('Lina', {
				className: '3b',
				teachers: '\nFrau Klein – Klassenlehrerin\nHerr Ost',
				costs: 'Klassenkasse 20 €\nKopien 2,50 €',
				notes: '29.12.: Klassenfahrt im Mai'
			})
		).toBe(
			'Lina, Klasse 3b. Lehrkraft: Frau Klein – Klassenlehrerin. Kosten bisher 22,50 Euro. Zuletzt notiert: 29.12.: Klassenfahrt im Mai'
		);
		expect(schoolFileSpeech('Ben', { className: '', teachers: '', costs: '', notes: '' })).toBe(
			'Ben.'
		);
	});
});

describe('Termine vor- und nachbereiten (P21b)', () => {
	it('sammelt Fragen ohne Doppelte', () => {
		let q = addQuestion([], 'wann ist die Klassenfahrt');
		expect(q).toEqual(['Wann ist die Klassenfahrt?']);
		expect(addQuestion(q, 'Wann ist die  Klassenfahrt?')).toBe(q);
		expect(addQuestion(q, 'ok')).toBe(q);
		q = addQuestion(q, 'Brauchen wir neue Hefte.');
		expect(q).toEqual(['Wann ist die Klassenfahrt?', 'Brauchen wir neue Hefte.']);
		const many = Array.from({ length: 25 }, (_, i) => `Frage Nummer ${i}`).reduce(addQuestion, []);
		expect(many).toHaveLength(20);
	});
	it('liest Fragen vor', () => {
		expect(questionsSpeech('Elternabend', [])).toBe(
			'Für „Elternabend“ ist noch keine Frage notiert.'
		);
		expect(questionsSpeech('Elternabend', ['A?'])).toBe('Eine Frage für „Elternabend“: 1. A?');
		expect(questionsSpeech('Elternabend', ['A?', 'B?'])).toBe(
			'2 Fragen für „Elternabend“: 1. A? 2. B?'
		);
	});
	it('fasst das Ergebnis für den Partner zusammen', () => {
		expect(
			resultMessage({
				title: 'Elterngespräch',
				day: '12.1.2027',
				result: ' Lina liest gut. ',
				follow: { title: 'Lesetest unterschreiben', due: '19.01.2027' },
				open: ['Wann ist die Klassenfahrt?']
			})
		).toBe(
			'Elterngespräch (12.1.2027): Lina liest gut. Frist 19.01.2027: Lesetest unterschreiben. Noch offen: Wann ist die Klassenfahrt?'
		);
		expect(
			resultMessage({ title: 'Arzt', day: '1.2.2027', result: 'Alles gut', follow: null, open: [] })
		).toBe('Arzt (1.2.2027): Alles gut');
	});
	it('findet den gemeinten Termin', () => {
		const ev = [
			{ title: 'Fußball' },
			{ title: 'Elternabend 3b' },
			{ title: 'Zahnarzt Lina' },
			{ title: 'Elternabend 5a' }
		];
		expect(pickEvent(ev, 'Elternabend')?.title).toBe('Elternabend 3b');
		expect(pickEvent(ev, 'Zahnarzt')?.title).toBe('Zahnarzt Lina');
		expect(pickEvent(ev, 'Elternabends')?.title).toBe('Elternabend 3b');
		expect(pickEvent(ev, 'Fußballtraining')?.title).toBe('Fußball');
		expect(pickEvent(ev, 'Kinderarzt')).toBeNull();
		expect(pickEvent(ev, 'Termin')?.title).toBe('Elternabend 3b');
		expect(pickEvent([{ title: 'Kino' }], '')).toBeNull();
	});
});
