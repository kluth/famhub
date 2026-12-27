import { describe, expect, it } from 'vitest';
import {
	canApprove,
	conflicting,
	dueForReview,
	guessTopic,
	initialStatus,
	tallyLabel,
	weekStart
} from './rules';

const rule = (o: Partial<Parameters<typeof conflicting>[1][number]> = {}) => ({
	id: 'r',
	topic: 'suesses',
	memberIds: [] as string[],
	authorId: 'mama',
	status: 'active',
	waitingFor: null as string | null,
	...o
});

describe('Regelbuch', () => {
	it('errät das Thema', () => {
		expect(guessTopic('Süßes nur nach dem Mittagessen')).toBe('suesses');
		expect(guessTopic('Fernsehen höchstens 30 Minuten')).toBe('medien');
		expect(guessTopic('Lina darf allein mit dem Bus fahren')).toBe('unterwegs');
		expect(guessTopic('Schuhe ausziehen')).toBeNull();
	});

	it('findet Widersprüche nur beim anderen Elternteil und für dieselben Kinder', () => {
		const existing = [
			rule({ id: 'a', authorId: 'mama', memberIds: ['ben'] }),
			rule({ id: 'b', authorId: 'papa', memberIds: ['ben'] }),
			rule({ id: 'c', authorId: 'mama', memberIds: ['lina'] }),
			rule({ id: 'd', authorId: 'mama', topic: 'medien' }),
			rule({ id: 'e', authorId: 'mama', status: 'retired' })
		];
		const found = conflicting({ topic: 'suesses', memberIds: ['ben'], authorId: 'papa' }, existing);
		expect(found.map((r) => r.id)).toEqual(['a']);
		const all = conflicting({ topic: 'suesses', memberIds: [], authorId: 'papa' }, existing);
		expect(all.map((r) => r.id)).toEqual(['a', 'c']);
	});

	it('Start: Eltern sofort, bei Widerspruch und per Stimme mit Daumen, Kinder als Vorschlag', () => {
		const base = {
			byParent: true,
			byVoice: false,
			authorId: 'papa',
			parentIds: ['papa', 'mama'],
			conflicts: []
		};
		expect(initialStatus(base)).toEqual({ status: 'active', waitingFor: null });
		expect(initialStatus({ ...base, conflicts: [rule()] })).toEqual({
			status: 'proposed',
			waitingFor: 'mama'
		});
		expect(initialStatus({ ...base, byVoice: true })).toEqual({
			status: 'proposed',
			waitingFor: 'mama'
		});
		expect(initialStatus({ ...base, byVoice: true, parentIds: ['papa'] })).toEqual({
			status: 'proposed',
			waitingFor: 'papa'
		});
		expect(initialStatus({ ...base, byParent: false })).toEqual({
			status: 'proposed',
			waitingFor: null
		});
	});

	it('Daumen: nur Eltern, und wenn jemand bestimmtes gefragt ist, nur diese Person', () => {
		const p = { id: 'mama', role: 'parent' };
		expect(canApprove(rule({ status: 'proposed' }), p)).toBe(true);
		expect(canApprove(rule({ status: 'proposed', waitingFor: 'papa' }), p)).toBe(false);
		expect(canApprove(rule({ status: 'proposed' }), { id: 'ben', role: 'child' })).toBe(false);
		expect(canApprove(rule(), p)).toBe(false);
	});

	it('Wiedervorlage, Woche, Strichliste', () => {
		expect(
			dueForReview(
				[
					{ status: 'active', reviewOn: '2026-12-01' },
					{ status: 'active', reviewOn: '2027-01-01' },
					{ status: 'retired', reviewOn: '2026-01-01' },
					{ status: 'active', reviewOn: null }
				],
				'2026-12-28'
			)
		).toHaveLength(1);
		expect(weekStart('2026-12-31')).toBe('2026-12-28');
		expect(weekStart('2026-12-28')).toBe('2026-12-28');
		expect(weekStart('2027-01-03')).toBe('2026-12-28');
		expect(tallyLabel('ein Eis')).toBe('Eis');
		expect(tallyLabel('einen Lolli gegessen')).toBe('Lolli');
		expect(tallyLabel('')).toBeNull();
	});
});
