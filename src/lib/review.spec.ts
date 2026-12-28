import { describe, expect, it } from 'vitest';
import { ageSuggestions, bedtimeGuide, birthdayWindow, staleItems } from './review';

describe('Alters-Check', () => {
	it('findet den Geburtstag eine Woche vorher bis drei Wochen danach', () => {
		expect(birthdayWindow('2019-03-10', '2027-03-02')).toBeNull();
		expect(birthdayWindow('2019-03-10', '2027-03-03')).toEqual({ age: 8, day: '2027-03-10' });
		expect(birthdayWindow('2019-03-10', '2027-03-31')).toEqual({ age: 8, day: '2027-03-10' });
		expect(birthdayWindow('2019-03-10', '2027-04-01')).toBeNull();
		// Über den Jahreswechsel und am 29.2.
		expect(birthdayWindow('2018-01-02', '2026-12-28')).toEqual({ age: 9, day: '2027-01-02' });
		expect(birthdayWindow('2016-02-29', '2027-02-28')).toEqual({ age: 11, day: '2027-02-28' });
		expect(birthdayWindow(null, '2027-02-28')).toBeNull();
	});

	it('schlägt nur vor, was passt', () => {
		expect(bedtimeGuide(8)).toBe('20:00');
		const child = {
			displayName: 'Lina',
			birthday: '2019-03-10',
			bedtime: '19:30',
			voiceByName: false,
			beliefs: ['Zahnfee'],
			hasAccount: false
		};
		expect(ageSuggestions(child, 8).map((s) => s.key)).toEqual([
			'bedtime',
			'voice',
			'beliefs',
			'rewards'
		]);
		expect(ageSuggestions(child, 8)[0].value).toBe('20:00');
		expect(
			ageSuggestions({ ...child, bedtime: '20:15', voiceByName: true, beliefs: [] }, 7)
		).toEqual([]);
	});
});

describe('Aufräum-Assistent', () => {
	const today = '2027-03-01';
	it('schlägt Ungenutztes ab 8 Wochen vor, Neues und Behaltenes nicht', () => {
		const list = staleItems(
			today,
			[
				{ kind: 'chore', id: 'a', title: 'Alt', created: '2026-10-01', lastUsed: '2026-12-01' },
				{ kind: 'chore', id: 'b', title: 'Neu', created: '2027-02-01', lastUsed: null },
				{ kind: 'chore', id: 'c', title: 'Aktiv', created: '2026-10-01', lastUsed: '2027-02-27' },
				{ kind: 'reward', id: 'd', title: 'Kino', created: '2026-10-01', lastUsed: null },
				{ kind: 'reward', id: 'e', title: 'Eis', created: '2026-10-01', lastUsed: null },
				{
					kind: 'rule',
					id: 'f',
					title: 'Medien',
					created: '2026-10-01',
					lastUsed: null,
					reviewOn: '2027-02-28'
				}
			],
			new Set(['reward:e'])
		);
		expect(list.map((c) => `${c.id}: ${c.reason}`)).toEqual([
			'a: seit 8 Wochen nicht erledigt',
			'd: noch nie eingelöst',
			'f: Wiedervorlage ist fällig'
		]);
	});
});
