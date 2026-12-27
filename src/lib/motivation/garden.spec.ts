import { describe, expect, it } from 'vitest';
import { addDays } from '#lib/chores/schedule.js';
import {
	bloomNotice,
	bloomTarget,
	canBeHabit,
	FLOWERS,
	flowerFor,
	growth,
	MAX_HISTORY_DAYS,
	plantIcon,
	stageOf
} from './garden.js';

const daily = { recurrence: 'daily' as const, weekdays: [] };
const schooldays = { recurrence: 'weekdays' as const, weekdays: [1, 2, 3, 4, 5] };
const MONDAY = '2026-01-05';

function days(from: string, count: number): Set<string> {
	return new Set(Array.from({ length: count }, (_, i) => addDays(from, i)));
}

describe('Gewohnheits-Garten', () => {
	it('erlaubt Gewohnheiten nur für wiederkehrende Aufgaben je Person', () => {
		expect(canBeHabit({ ...daily, assignment: 'each' })).toBe(true);
		expect(canBeHabit({ ...daily, assignment: 'rotating' })).toBe(false);
		expect(canBeHabit({ ...daily, assignment: 'anyone' })).toBe(false);
		expect(canBeHabit({ recurrence: 'once', weekdays: [], assignment: 'each' })).toBe(false);
		expect(canBeHabit({ recurrence: 'weekly', weekdays: [], assignment: 'each' })).toBe(true);
	});

	it('braucht rund sechs Wochen mit 85 % zum Blühen', () => {
		expect(bloomTarget(daily)).toBe(36);
		expect(bloomTarget(schooldays)).toBe(26);
		expect(bloomTarget({ recurrence: 'weekdays', weekdays: [6] })).toBe(6);
		expect(bloomTarget({ recurrence: 'weekly', weekdays: [] })).toBe(6);
		expect(bloomTarget({ recurrence: 'weekdays', weekdays: [] })).toBe(3);
	});

	it('wächst mit jedem geschafften Tag und zählt die Serie', () => {
		const today = addDays(MONDAY, 9);
		const g = growth(daily, MONDAY, today, days(MONDAY, 10));
		expect(g).toEqual({ growth: 10, target: 36, stage: 'sprout', thirsty: false, streak: 10 });
	});

	it('ist heute durstig, solange es nicht erledigt ist – ohne Abzug', () => {
		const today = addDays(MONDAY, 3);
		const g = growth(daily, MONDAY, today, days(MONDAY, 3));
		expect(g.growth).toBe(3);
		expect(g.thirsty).toBe(true);
		expect(g.streak).toBe(3);
	});

	it('ruht an Fehltagen: kein Welken, die Serie reißt nicht', () => {
		const done = days(MONDAY, 5);
		done.delete(addDays(MONDAY, 2));
		const g = growth(daily, MONDAY, addDays(MONDAY, 4), done, new Set([addDays(MONDAY, 2)]));
		expect(g.growth).toBe(4);
		expect(g.streak).toBe(4);
	});

	it('verliert durch verpasste Tage einen Schritt, aber nie unter null', () => {
		const done = days(MONDAY, 5);
		done.delete(addDays(MONDAY, 2));
		const g = growth(daily, MONDAY, addDays(MONDAY, 4), done);
		// +1 +1 −1 +1 +1
		expect(g.growth).toBe(3);
		expect(g.streak).toBe(2);
		const none = growth(daily, MONDAY, addDays(MONDAY, 4), new Set([addDays(MONDAY, 4)]));
		expect(none.growth).toBe(1);
		expect(none.stage).toBe('sprout');
		expect(growth(daily, MONDAY, addDays(MONDAY, 4), new Set()).growth).toBe(0);
	});

	it('zählt nur die geplanten Wochentage', () => {
		// Mo–So, Wochenende nicht geplant und nicht erledigt
		const g = growth(schooldays, MONDAY, addDays(MONDAY, 6), days(MONDAY, 5));
		expect(g.growth).toBe(5);
		expect(g.thirsty).toBe(false);
		expect(g.streak).toBe(5);
	});

	it('blüht nach genug Tagen und wächst nicht darüber hinaus', () => {
		const today = addDays(MONDAY, 39);
		const g = growth(daily, MONDAY, today, days(MONDAY, 40));
		expect(g.growth).toBe(36);
		expect(g.stage).toBe('bloom');
		expect(g.streak).toBe(40);
		// danach ein verpasster Tag: wieder unter dem Ziel
		const missed = growth(daily, MONDAY, addDays(MONDAY, 41), days(MONDAY, 40));
		expect(missed.growth).toBe(35);
		expect(missed.thirsty).toBe(true);
	});

	it('schaut höchstens gut ein Jahr zurück und ignoriert Tage vor dem Start', () => {
		const today = '2027-06-01';
		const long = growth(daily, '2020-01-01', today, new Set());
		expect(long.growth).toBe(0);
		const recent = growth(daily, '2020-01-01', today, new Set([addDays(today, -1)]));
		expect(recent.growth).toBe(1);
		const old = new Set([addDays(today, -MAX_HISTORY_DAYS - 1)]);
		expect(growth(daily, '2020-01-01', today, old).growth).toBe(0);
		expect(growth(daily, MONDAY, addDays(MONDAY, 1), new Set([addDays(MONDAY, -1)])).growth).toBe(
			0
		);
		expect(growth(daily, addDays(MONDAY, 5), MONDAY, new Set()).thirsty).toBe(false);
	});

	it('teilt das Wachstum in Stufen ein', () => {
		expect(stageOf(0, 30)).toBe('seed');
		expect(stageOf(-2, 30)).toBe('seed');
		expect(stageOf(1, 30)).toBe('sprout');
		expect(stageOf(9, 30)).toBe('sprout');
		expect(stageOf(10, 30)).toBe('leaves');
		expect(stageOf(19, 30)).toBe('leaves');
		expect(stageOf(20, 30)).toBe('bud');
		expect(stageOf(29, 30)).toBe('bud');
		expect(stageOf(30, 30)).toBe('bloom');
	});

	it('gibt jeder Gewohnheit immer dieselbe Blume', () => {
		const id = '8a1f2c34-0000-4000-8000-000000000001';
		expect(flowerFor(id)).toBe(flowerFor(id));
		expect(FLOWERS).toContain(flowerFor(id));
		expect(flowerFor('a')).toBe(FLOWERS[97 % FLOWERS.length]);
		expect(flowerFor('ab')).toBe(FLOWERS[(97 * 31 + 98) % FLOWERS.length]);
		const many = new Set(Array.from({ length: 30 }, (_, i) => flowerFor(`id-${i}`)));
		expect(many.size).toBeGreaterThan(3);
		expect(plantIcon('bloom', 'a')).toBe(flowerFor('a'));
		expect(plantIcon('seed', 'a')).toBe('🌰');
		expect(plantIcon('bud', 'a')).toBe('🪴');
	});

	it('formuliert die Blüh-Nachricht', () => {
		expect(bloomNotice('Emma', 'Zähne putzen', '🌷')).toEqual({
			title: '🌷 Emmas „Zähne putzen“ blüht!',
			body: '6 Wochen geschafft – das ist jetzt Gewohnheit. Ab sofort ohne Punkte.'
		});
	});
});
