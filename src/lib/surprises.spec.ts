import { describe, expect, it } from 'vitest';
import {
	adventDay,
	beliefNote,
	cleanBeliefs,
	drawWichtel,
	giftsMissingText,
	huntAnswerMatches,
	visibleNow
} from './surprises';

describe('Kinderglaube', () => {
	it('nur Kinder, die (noch) glauben', () => {
		expect(
			beliefNote([
				{ name: 'Lina', beliefs: ['zahnfee', 'christkind'] },
				{ name: 'Tom', beliefs: [] }
			])
		).toBe('Lina: Christkind, Zahnfee');
		expect(beliefNote([{ name: 'Tom', beliefs: [] }])).toBeNull();
		expect(cleanBeliefs(['osterhase', 'einhorn'])).toEqual(['osterhase']);
	});
});

describe('Geschenke', () => {
	it('„Was fehlt noch?“ zählt nur Ideen', () => {
		expect(giftsMissingText([{ for: 'Lina', title: 'Roller', status: 'versteckt' }])).toBe(
			'Alle Geschenke sind besorgt.'
		);
		expect(
			giftsMissingText([
				{ for: 'Lina', title: 'Buch', status: 'idee' },
				{ for: 'Lina', title: 'Stifte', status: 'idee' },
				{ for: 'Oma', title: 'Schal', status: 'idee' },
				{ for: 'Tom', title: 'Ball', status: 'besorgt' }
			])
		).toBe('Noch zu besorgen – für Lina: Buch, Stifte; für Oma: Schal.');
	});
});

describe('Advent, Wichteln, Schatzsuche', () => {
	it('Türchen nur vom 1. bis 24. Dezember', () => {
		expect(adventDay('2026-12-01')).toBe(1);
		expect(adventDay('2026-12-24')).toBe(24);
		expect(adventDay('2026-12-25')).toBeNull();
		expect(adventDay('2026-11-30')).toBeNull();
	});

	it('Wichteln: niemand zieht sich selbst, alle kommen dran', () => {
		for (let seed = 0; seed < 50; seed++) {
			let x = seed + 1;
			const random = () => (x = (x * 16807) % 2147483647) / 2147483647;
			const ids = ['a', 'b', 'c', 'd', 'e'];
			const pairs = drawWichtel(ids, random);
			expect(Object.keys(pairs).sort()).toEqual(ids);
			expect(Object.values(pairs).sort()).toEqual(ids);
			for (const [giver, receiver] of Object.entries(pairs)) expect(giver).not.toBe(receiver);
		}
		expect(() => drawWichtel(['a'])).toThrow();
	});

	it('Lösungswort im Satz, Umlaute egal', () => {
		expect(huntAnswerMatches('Das Wort ist Gießkanne!', 'giesskanne')).toBe(true);
		expect(huntAnswerMatches('Kanne', 'Gießkanne')).toBe(false);
		expect(huntAnswerMatches('Schrank', '')).toBe(false);
	});

	it('Zeitversetzte Nachricht erst ab dem Termin', () => {
		const now = new Date('2026-05-09T08:00:00Z');
		expect(visibleNow(null, now)).toBe(true);
		expect(visibleNow(new Date('2026-05-09T07:59:00Z'), now)).toBe(true);
		expect(visibleNow(new Date('2026-05-09T08:01:00Z'), now)).toBe(false);
	});
});
