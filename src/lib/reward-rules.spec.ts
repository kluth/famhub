import { describe, expect, it } from 'vitest';
import { isPrivilege, rewardFits, rewardScope, rewardsFor } from './reward-rules';

const today = '2026-12-29';
const lina = { id: 'lina', role: 'child', birthday: '2014-05-01' }; // 12
const ben = { id: 'ben', role: 'child', birthday: '2019-12-30' }; // 6
const mama = { id: 'mama', role: 'parent', birthday: null };
const all = { id: 'a', memberIds: [], minAge: null, cost: 10 };
const onlyBen = { id: 'b', memberIds: ['ben'], minAge: null, cost: 5 };
const teen = { id: 'c', memberIds: [], minAge: 12, cost: 0 };

describe('Belohnungen je Kind und Alter', () => {
	it('prüft Kind und Alter', () => {
		expect(rewardFits(all, lina, today)).toBe(true);
		expect(rewardFits(onlyBen, lina, today)).toBe(false);
		expect(rewardFits(onlyBen, ben, today)).toBe(true);
		expect(rewardFits(teen, lina, today)).toBe(true);
		expect(rewardFits(teen, ben, today)).toBe(false);
		expect(rewardFits(teen, { id: 'x', birthday: null }, today)).toBe(false);
		expect(rewardFits(teen, { id: 'y', birthday: '2014-12-30' }, today)).toBe(false);
	});

	it('zeigt jedem das Passende', () => {
		const list = [all, onlyBen, teen];
		expect(rewardsFor(list, lina, today).map((r) => r.id)).toEqual(['a', 'c']);
		expect(rewardsFor(list, ben, today).map((r) => r.id)).toEqual(['a', 'b']);
		expect(rewardsFor(list, mama, today).map((r) => r.id)).toEqual(['a', 'b', 'c']);
		expect(rewardsFor(list, null, today).map((r) => r.id)).toEqual(['a']);
	});

	it('Privileg und Kurztext', () => {
		expect(isPrivilege(teen)).toBe(true);
		expect(isPrivilege(all)).toBe(false);
		const names = (id: string) => ({ ben: 'Ben', lina: 'Lina' })[id] ?? '';
		expect(rewardScope({ memberIds: ['ben', 'lina'], minAge: 12, cost: 1 }, names)).toBe(
			'nur Ben, Lina · ab 12'
		);
		expect(rewardScope(all, names)).toBe('');
	});
});
