import { describe, expect, it } from 'vitest';
import {
	RESEARCH_EVERY_DAYS,
	parseResearch,
	researchDiff,
	researchDue,
	researchPrompt
} from './contract-research.js';

describe('KI-Recherche zu Verträgen', () => {
	it('Prompt mit Art, Betrag, Abbuchung und Notiz', () => {
		expect(
			researchPrompt([
				{
					id: 'c1',
					name: 'Netflix Standard',
					kind: 'subscription',
					amountCents: 1399,
					everyMonths: 1,
					note: null
				},
				{
					id: 'c2',
					name: 'Stadtwerke Strom',
					kind: 'energy',
					amountCents: 9000,
					everyMonths: 12,
					note: 'Tarif Öko'
				},
				{ id: 'c3', name: 'X', kind: 'gibtsnicht', amountCents: 100, everyMonths: 2, note: null }
			])
		).toBe(
			'Verträge (id · Art · Name · gezahlt je Abbuchung · Abbuchung · Notiz):\n' +
				'- c1 · Abo / Streaming · Netflix Standard · 13.99 € · monatlich\n' +
				'- c2 · Strom / Gas · Stadtwerke Strom · 90.00 € · jährlich · Tarif Öko\n' +
				'- c3 · Sonstiges · X · 1.00 € · alle 2 Monate'
		);
	});

	it('liest die Antwort streng', () => {
		const text = `Ergebnis: {"results":[
			{"id":"c1","euro":"15,99","note":" Preiserhöhung seit Juli ","url":"https://netflix.com/de"},
			{"id":"c1","euro":1,"note":"doppelt","url":null},
			{"id":"c2","euro":null,"note":"Tarif gibt es nicht mehr","url":"http://unsicher"},
			{"id":"c3","euro":null,"note":"  ","url":null},
			{"id":"c9","euro":5,"note":"fremd","url":null},
			"x"]}`;
		expect(parseResearch(text, ['c1', 'c2', 'c3'])).toEqual([
			{ id: 'c1', cents: 1599, note: 'Preiserhöhung seit Juli', url: 'https://netflix.com/de' },
			{ id: 'c2', cents: null, note: 'Tarif gibt es nicht mehr', url: null }
		]);
		expect(parseResearch('{"results":[{"id":"c1","euro":4}]}', ['c1'])).toEqual([
			{ id: 'c1', cents: 400, note: null, url: null }
		]);
		expect(parseResearch('keine Daten', ['c1'])).toEqual([]);
		expect(parseResearch('{kaputt}', ['c1'])).toEqual([]);
		expect(parseResearch('{"results":"x"}', ['c1'])).toEqual([]);
		expect(parseResearch('} {', ['c1'])).toEqual([]);
		expect(
			parseResearch(`{"results":[{"id":"c1","euro":1,"note":"${'n'.repeat(400)}"}]}`, ['c1'])[0]
				.note
		).toHaveLength(300);
	});

	it('Unterschied zum gezahlten Beitrag', () => {
		expect(researchDiff(1399, 1599)).toBe('higher');
		expect(researchDiff(1399, 1299)).toBe('lower');
		expect(researchDiff(1399, 1399)).toBe('same');
		expect(researchDiff(1399, null)).toBeNull();
	});

	it('von selbst nur Abos, Handy und Strom, alle 30 Tage', () => {
		const now = new Date('2027-02-01T12:00:00Z');
		const ago = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
		const c = { kind: 'subscription', cancelledAt: null, researchedAt: null };
		expect(researchDue(c, now)).toBe(true);
		expect(researchDue({ ...c, kind: 'phone' }, now)).toBe(true);
		expect(researchDue({ ...c, kind: 'energy' }, now)).toBe(true);
		expect(researchDue({ ...c, kind: 'insurance' }, now)).toBe(false);
		expect(researchDue({ ...c, kind: 'club' }, now)).toBe(false);
		expect(researchDue({ ...c, cancelledAt: ago(1) }, now)).toBe(false);
		expect(researchDue({ ...c, researchedAt: ago(RESEARCH_EVERY_DAYS) }, now)).toBe(true);
		expect(researchDue({ ...c, researchedAt: ago(RESEARCH_EVERY_DAYS - 0.01) }, now)).toBe(false);
	});
});
