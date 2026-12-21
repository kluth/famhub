import { describe, expect, it } from 'vitest';
import {
	filterApplies,
	isFilterScope,
	isVisible,
	KIOSK_VIEWER,
	memberViewer,
	normalize,
	parsePattern,
	privateOwner,
	titleMatches,
	type CalendarFilter
} from './filters.js';

const papa = 'papa';
const mama = 'mama';
const kiosk = { kind: 'kiosk' } as const;
const asPapa = { kind: 'member', memberId: papa } as const;
const asMama = { kind: 'member', memberId: mama } as const;

const coursera: CalendarFilter = { memberId: papa, pattern: 'Coursera', scope: 'private' };
const yoga: CalendarFilter = { memberId: mama, pattern: 'yoga', scope: 'kiosk' };

describe('Vergleich', () => {
	it('ignoriert Groß/klein, Leerraum und Sonderformen', () => {
		expect(normalize('  Coursera  Lernzeit ')).toBe('coursera lernzeit');
		expect(normalize('ＣＯＵＲＳＥＲＡ')).toBe('coursera');
		expect(normalize('STRASSE Ä')).toBe('strasse ä');
		expect(titleMatches('Lernzeit: COURSERA – Kurs 3', 'coursera')).toBe(true);
		expect(titleMatches('Coursera\tLernzeit', 'coursera lernzeit')).toBe(true);
		expect(titleMatches('Zahnarzt', 'coursera')).toBe(false);
		expect(titleMatches('Zahnarzt', '   ')).toBe(false);
	});

	it('prüft den Suchtext', () => {
		expect(parsePattern('  Coursera   Lernzeit ')).toBe('Coursera Lernzeit');
		expect(parsePattern('a')).toBeNull();
		expect(parsePattern('ab')).toBe('ab');
		expect(parsePattern('x'.repeat(100))).toHaveLength(100);
		expect(parsePattern('x'.repeat(101))).toBeNull();
		expect(parsePattern('   ')).toBeNull();
	});

	it('kennt nur die beiden Arten', () => {
		expect(isFilterScope('private')).toBe(true);
		expect(isFilterScope('kiosk')).toBe(true);
		expect(isFilterScope('alle')).toBe(false);
	});
});

describe('Regeln', () => {
	const mine = { title: 'Coursera: Lernzeit', ownerId: papa };
	const mamas = { title: 'Coursera: Lernzeit', ownerId: mama };
	const family = { title: 'Coursera: Lernzeit', ownerId: null };

	it('„nur für mich“ gilt nur für die eigenen Kalender', () => {
		expect(filterApplies(coursera, mine)).toBe(true);
		expect(filterApplies(coursera, mamas)).toBe(false);
		expect(filterApplies(coursera, family)).toBe(false);
		expect(filterApplies(coursera, { title: 'Zahnarzt', ownerId: papa })).toBe(false);
	});

	it('„nicht am Tablet“ gilt für alle Kalender', () => {
		const t = { title: 'Yoga am Abend', ownerId: papa };
		expect(filterApplies(yoga, t)).toBe(true);
		expect(filterApplies(yoga, { ...t, ownerId: null })).toBe(true);
		expect(filterApplies(yoga, { ...t, title: 'Zahnarzt' })).toBe(false);
	});

	it('private Termine sieht nur die Besitzerin der Regel', () => {
		expect(privateOwner(mine, [coursera])).toBe(papa);
		expect(privateOwner(mine, [yoga])).toBeNull();
		expect(privateOwner(mamas, [coursera])).toBeNull();
		expect(isVisible(mine, [coursera], asPapa)).toBe(true);
		expect(isVisible(mine, [coursera], asMama)).toBe(false);
		expect(isVisible(mine, [coursera], kiosk)).toBe(false);
		// Mamas gleichnamiger Termin bleibt für alle sichtbar
		expect(isVisible(mamas, [coursera], asMama)).toBe(true);
		expect(isVisible(mamas, [coursera], asPapa)).toBe(true);
		expect(isVisible(mamas, [coursera], kiosk)).toBe(true);
	});

	it('Tablet-Regeln verstecken nur am Tablet', () => {
		const t = { title: 'Yoga', ownerId: papa };
		expect(isVisible(t, [yoga], kiosk)).toBe(false);
		expect(isVisible(t, [yoga], asPapa)).toBe(true);
		expect(isVisible(t, [yoga], asMama)).toBe(true);
	});

	it('ohne Regeln ist alles sichtbar', () => {
		expect(isVisible(mine, [], kiosk)).toBe(true);
		expect(isVisible(mine, [], asMama)).toBe(true);
		expect(privateOwner(mine, [])).toBeNull();
	});
});

describe('Betrachter', () => {
	it('Tablet und Personen', () => {
		expect(KIOSK_VIEWER).toEqual({ kind: 'kiosk' });
		expect(memberViewer('x')).toEqual({ kind: 'member', memberId: 'x' });
	});
});
