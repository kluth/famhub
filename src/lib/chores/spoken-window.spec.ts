import { expect, it } from 'vitest';
import { spokenChore } from './spoken-window';

it('sagt beim Vorlesen, wie viel Zeit noch bleibt', () => {
	expect(spokenChore({ title: 'Zähne putzen', window: null })).toBe('Zähne putzen');
	expect(
		spokenChore({ title: 'Stall', window: { end: '2027-01-03', daysLeft: 0, overdue: true } })
	).toBe('Stall, überfällig');
	expect(
		spokenChore({ title: 'Stall', window: { end: '2027-01-03', daysLeft: 1, overdue: false } })
	).toBe('Stall, heute letzter Tag');
	expect(
		spokenChore({ title: 'Rad', window: { end: '2027-01-10', daysLeft: 5, overdue: false } })
	).toBe('Rad, Zeit bis Sonntag');
	expect(
		spokenChore({ title: 'Rad', window: { end: '2027-01-08', daysLeft: 2, overdue: false } })
	).toBe('Rad, Zeit bis Freitag');
});
