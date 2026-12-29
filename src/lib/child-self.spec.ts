import { describe, expect, it } from 'vitest';
import {
	aloneAtHome,
	aloneGreeting,
	hardDayActive,
	hardDayReply,
	teaseAllowed,
	trustedPeople
} from './child-self';

const NOW = new Date('2026-12-29T15:00:00Z');

describe('Schwerer Tag', () => {
	it('gilt bis zum gesetzten Zeitpunkt', () => {
		expect(hardDayActive(null, NOW)).toBe(false);
		expect(hardDayActive(undefined, NOW)).toBe(false);
		expect(hardDayActive(new Date('2026-12-29T22:59:00Z'), NOW)).toBe(true);
		expect(hardDayActive('2026-12-29T15:00:00Z', NOW)).toBe(false);
		expect(hardDayActive('2026-12-29T14:00:00Z', NOW)).toBe(false);
	});

	it('Vertrauenspersonen: Eltern vor Gästen, nie man selbst, keine Kinder', () => {
		const people = [
			{ id: 'g', displayName: 'Oma', role: 'guest' },
			{ id: 'l', displayName: 'Lina', role: 'child' },
			{ id: 'b', displayName: 'Ben', role: 'child' },
			{ id: 'm', displayName: 'Mama', role: 'parent' },
			{ id: 'p', displayName: 'Papa', role: 'parent' }
		];
		expect(trustedPeople(people, 'l')).toEqual(['Mama', 'Papa', 'Oma']);
		expect(trustedPeople(people, 'm')).toEqual(['Papa', 'Oma']);
	});

	it('antwortet einfühlsam, mit Vertrauenspersonen und für Kinder mit 116 111', () => {
		expect(hardDayReply('Lina', ['Mama', 'Papa'], true)).toBe(
			'Das tut mir leid, Lina. Heute lasse ich die frechen Sprüche weg. Wenn du reden magst: Mama oder Papa sind für dich da. Und die Nummer gegen Kummer hört dir auch zu: 116 111, kostenlos und anonym.'
		);
		expect(hardDayReply('Papa', ['Mama'], false)).toBe(
			'Das tut mir leid, Papa. Heute lasse ich die frechen Sprüche weg. Wenn du reden magst: Mama ist für dich da.'
		);
		expect(hardDayReply('Ben', [], false)).toBe(
			'Das tut mir leid, Ben. Heute lasse ich die frechen Sprüche weg.'
		);
	});
});

describe('Allein zu Hause', () => {
	it('nur, wenn seit zwei Stunden kein Elternteil gesehen wurde', () => {
		expect(aloneAtHome(null, NOW)).toBe(true);
		expect(aloneAtHome(new Date('2026-12-29T12:59:00Z'), NOW)).toBe(true);
		expect(aloneAtHome(new Date('2026-12-29T13:00:00Z'), NOW)).toBe(false);
		expect(aloneAtHome(new Date('2026-12-29T14:30:00Z'), NOW)).toBe(false);
	});

	it('leise Begrüßung mit Plan', () => {
		expect(
			aloneGreeting({
				name: 'Lina',
				nextEvent: { title: 'Klavier', time: '16:30' },
				openChores: ['Zimmer', 'Hausaufgaben', 'Blumen', 'Müll']
			})
		).toBe(
			'Hallo Lina, schön, dass du da bist. Um 16:30 ist Klavier. Noch offen: Zimmer, Hausaufgaben und Blumen. Ich sage deinen Eltern leise Bescheid.'
		);
		expect(aloneGreeting({ name: 'Ben', nextEvent: null, openChores: [] })).toBe(
			'Hallo Ben, schön, dass du da bist. Ich sage deinen Eltern leise Bescheid.'
		);
	});
});

describe('Veräppeln', () => {
	it('nie an schweren Tagen, nie vor Gästen oder Fremden', () => {
		expect(teaseAllowed(true, { hardDay: false, outsiders: false })).toBe(true);
		expect(teaseAllowed(false, { hardDay: false, outsiders: false })).toBe(false);
		expect(teaseAllowed(true, { hardDay: true, outsiders: false })).toBe(false);
		expect(teaseAllowed(true, { hardDay: false, outsiders: true })).toBe(false);
	});
});
