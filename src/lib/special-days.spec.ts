import { describe, expect, it } from 'vitest';
import {
	eveningNotice,
	isValidDate,
	nextOccurrence,
	sleepLabel,
	specialTitle,
	upcomingDays,
	type SpecialSource
} from './special-days';

const lina: SpecialSource = {
	key: 'member:1',
	title: 'Lina',
	icon: '🎂',
	date: '2019-12-24',
	kind: 'birthday',
	memberId: '1'
};
const urlaub: SpecialSource = {
	key: 'c:1',
	title: 'Urlaub',
	icon: '🏖️',
	date: '2027-01-02',
	kind: 'once'
};
const hochzeit: SpecialSource = {
	key: 'c:2',
	title: 'Hochzeitstag',
	icon: '💍',
	date: '2015-06-20',
	kind: 'yearly'
};

describe('Besondere Tage', () => {
	it('prüft Daten streng', () => {
		expect(isValidDate('2026-02-28')).toBe(true);
		expect(isValidDate('2026-02-29')).toBe(false);
		expect(isValidDate('2028-02-29')).toBe(true);
		expect(isValidDate('2026-13-01')).toBe(false);
		expect(isValidDate('24.12.2019')).toBe(false);
	});

	it('findet das nächste Vorkommen', () => {
		expect(nextOccurrence(lina, '2026-12-20')).toBe('2026-12-24');
		expect(nextOccurrence(lina, '2026-12-24')).toBe('2026-12-24');
		expect(nextOccurrence(lina, '2026-12-25')).toBe('2027-12-24');
		expect(nextOccurrence(urlaub, '2027-01-03')).toBeNull();
		// 29. Februar in Nicht-Schaltjahren am 28.
		expect(nextOccurrence({ date: '2016-02-29', kind: 'birthday' }, '2027-01-01')).toBe(
			'2027-02-28'
		);
		expect(nextOccurrence({ date: '2016-02-29', kind: 'birthday' }, '2028-01-01')).toBe(
			'2028-02-29'
		);
	});

	it('sortiert nach Nähe und berechnet Alter', () => {
		const list = upcomingDays([hochzeit, urlaub, lina], '2026-12-20', 30);
		expect(list.map((d) => [d.title, d.days, d.years])).toEqual([
			['Lina', 4, 7],
			['Urlaub', 13, null]
		]);
		expect(upcomingDays([hochzeit], '2026-06-01', 30)[0]).toMatchObject({ days: 19, years: 11 });
	});

	it('spricht kindgerecht', () => {
		expect(sleepLabel(0)).toBe('Heute! 🎉');
		expect(sleepLabel(1)).toBe('Morgen');
		expect(sleepLabel(5)).toBe('Noch 5× schlafen');
		expect(specialTitle({ title: 'Lina', kind: 'birthday', years: 7 })).toBe('Lina wird 7');
		expect(specialTitle({ title: 'Hochzeitstag', kind: 'yearly', years: 11 })).toBe(
			'Hochzeitstag (11.)'
		);
		expect(eveningNotice({ title: 'Lina', kind: 'birthday', years: 7, icon: '🎂' }).title).toBe(
			'🎂 Morgen hat Lina Geburtstag'
		);
		expect(eveningNotice({ title: 'Urlaub', kind: 'once', years: null, icon: '🏖️' }).title).toBe(
			'🏖️ Morgen: Urlaub'
		);
	});
});
