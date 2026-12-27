import { describe, expect, it } from 'vitest';
import {
	EMPTY_PRESENCE,
	LEAVE_MS,
	PresenceTracker,
	isNear,
	kioskMode,
	canSee,
	forPerson,
	secretVisible
} from './presence';

describe('PresenceTracker', () => {
	it('nimmt Personen erst nach zwei Sichtungen auf und lässt sie verzögert gehen', () => {
		const t = new PresenceTracker();
		expect(t.update([{ memberId: 'ben', near: false }], 0).members).toEqual([]);
		expect(t.update([{ memberId: 'ben', near: false }], 1000).members).toEqual(['ben']);
		// Kurz weggeschaut: bleibt (gegen Flackern)
		expect(t.update([], 10_000).members).toEqual(['ben']);
		expect(t.update([], 1000 + LEAVE_MS + 1).members).toEqual([]);
	});
	it('mehrere, nah und Fremde', () => {
		const t = new PresenceTracker();
		const round = [
			{ memberId: 'ben', near: true },
			{ memberId: 'lina', near: false },
			{ memberId: null, near: false }
		];
		t.update(round, 0);
		const p = t.update(round, 2000);
		expect(p.members).toEqual(['ben', 'lina']);
		expect(p.near).toBe('ben');
		expect(p.strangers).toBe(true);
	});
	it('ein einzelnes Unbekanntes reicht nicht', () => {
		const t = new PresenceTracker();
		expect(t.update([{ memberId: null, near: false }], 0).strangers).toBe(false);
	});
});

describe('isNear', () => {
	it('ab gut einem Viertel der Bildbreite', () => {
		expect(isNear(200, 640)).toBe(true);
		expect(isNear(100, 640)).toBe(false);
		expect(isNear(100, 0)).toBe(false);
	});
});

describe('kioskMode', () => {
	const now = new Date('2026-12-27T18:00:00Z');
	it('Party vor Besuch vor Familie', () => {
		const later = new Date('2026-12-27T22:00:00Z');
		const two = { members: ['a', 'b'], strangers: false, near: null };
		expect(kioskMode({ presence: two, visitorsUntil: later, partyUntil: later, now })).toBe(
			'party'
		);
		expect(kioskMode({ presence: two, visitorsUntil: later, partyUntil: null, now })).toBe(
			'visitors'
		);
		expect(kioskMode({ presence: two, visitorsUntil: null, partyUntil: null, now })).toBe('group');
		expect(
			kioskMode({
				presence: { ...EMPTY_PRESENCE, strangers: true },
				visitorsUntil: null,
				partyUntil: null,
				now
			})
		).toBe('visitors');
		expect(
			kioskMode({ presence: EMPTY_PRESENCE, visitorsUntil: '2026-01-01', partyUntil: null, now })
		).toBe('empty');
	});
});

describe('Geheim vor …', () => {
	it('nur wenn ausschließlich Berechtigte da sind', () => {
		const base = { activeId: 'mama', present: ['mama'], strangers: false };
		expect(secretVisible([], { ...base, activeId: null })).toBe(true);
		expect(secretVisible(['lina'], base)).toBe(true);
		expect(secretVisible(['lina'], { ...base, present: ['mama', 'lina'] })).toBe(false);
		expect(secretVisible(['lina'], { ...base, activeId: null })).toBe(false);
		expect(secretVisible(['lina'], { ...base, activeId: 'lina' })).toBe(false);
		expect(secretVisible(['lina'], { ...base, strangers: true })).toBe(false);
	});
	it('in der App, am Tablet und für die KI', () => {
		const m = (memberId: string) => ({ kind: 'member' as const, memberId });
		expect(canSee({ hiddenFrom: ['lina'] }, m('lina'))).toBe(false);
		expect(canSee({ hiddenFrom: ['lina'] }, m('mama'))).toBe(true);
		expect(canSee({ privateTo: 'ben' }, m('mama'))).toBe(false);
		expect(canSee({ privateTo: 'ben' }, m('ben'))).toBe(true);
		expect(canSee({}, { kind: 'kiosk' })).toBe(true);
		expect(canSee({ hiddenFrom: ['lina'] }, { kind: 'kiosk' })).toBe(false);
		expect(canSee({ privateTo: 'ben' }, { kind: 'kiosk', activeId: 'ben', present: ['ben'] })).toBe(
			true
		);
		expect(
			canSee({ privateTo: 'ben' }, { kind: 'kiosk', activeId: 'ben', present: ['ben', 'mama'] })
		).toBe(false);
		expect(forPerson({ hiddenFrom: ['lina'] }, null)).toBe(false);
		expect(forPerson({ hiddenFrom: ['lina'] }, 'mama')).toBe(true);
	});
});
