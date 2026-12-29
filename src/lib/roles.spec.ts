import { describe, expect, it } from 'vitest';
import {
	childMayOpen,
	guestActive,
	guestMayOpen,
	isSignInVia,
	mayOpen,
	parentMayAct
} from './roles';

describe('parentMayAct', () => {
	it('Gesicht allein reicht für Eltern nicht', () => {
		expect(parentMayAct({ role: 'parent' }, 'face')).toBe(false);
		expect(parentMayAct({ role: 'parent' }, 'face+voice')).toBe(true);
		expect(parentMayAct({ role: 'parent' }, 'pin')).toBe(true);
		expect(parentMayAct({ role: 'parent' }, null)).toBe(true);
		expect(parentMayAct({ role: 'child' }, 'pin')).toBe(false);
		expect(parentMayAct({ role: 'guest' }, 'pin')).toBe(false);
		expect(parentMayAct(null, 'pin')).toBe(false);
	});
});

describe('Gäste', () => {
	const now = new Date('2026-12-27T12:00:00Z');
	it('gelten bis zum Ablauf', () => {
		expect(guestActive({ role: 'guest', guestUntil: new Date('2026-12-28T00:00:00Z') }, now)).toBe(
			true
		);
		expect(guestActive({ role: 'guest', guestUntil: new Date('2026-12-27T11:00:00Z') }, now)).toBe(
			false
		);
		expect(guestActive({ role: 'guest', guestUntil: null }, now)).toBe(false);
		expect(guestActive({ role: 'child' }, now)).toBe(true);
	});
	it('öffnen nur Freigegebenes', () => {
		expect(guestMayOpen('/app')).toBe(true);
		expect(guestMayOpen('/app/shopping/123')).toBe(true);
		expect(guestMayOpen('/app/health')).toBe(true);
		expect(guestMayOpen('/app/health/babysitter')).toBe(false);
		expect(guestMayOpen('/app/calendar/papierkorb')).toBe(false);
		expect(guestMayOpen('/app/settings')).toBe(false);
		expect(guestMayOpen('/app/members')).toBe(false);
		expect(guestMayOpen('/app/letters')).toBe(false);
		expect(guestMayOpen('/app/shoppingx')).toBe(false);
	});
	it('Anmeldearten', () => {
		expect(isSignInVia('face')).toBe(true);
		expect(isSignInVia('nose')).toBe(false);
	});
});

describe('Kinder mit eigenem Handy (P18)', () => {
	it('öffnen nur ihre Bereiche', () => {
		expect(childMayOpen('/app')).toBe(true);
		expect(childMayOpen('/app/')).toBe(true);
		expect(childMayOpen('/app/chores')).toBe(true);
		expect(childMayOpen('/app/calendar/abc')).toBe(true);
		expect(childMayOpen('/app/wishes')).toBe(true);
		expect(childMayOpen('/app/calendar/new')).toBe(false);
		expect(childMayOpen('/app/calendar/settings')).toBe(false);
		expect(childMayOpen('/app/calendar/abos')).toBe(false);
		expect(childMayOpen('/app/shopping')).toBe(false);
		expect(childMayOpen('/app/settings')).toBe(false);
		expect(childMayOpen('/app/choresx')).toBe(false);
	});

	it('je Rolle', () => {
		expect(mayOpen('parent', '/app/settings')).toBe(true);
		expect(mayOpen('guest', '/app/shopping')).toBe(true);
		expect(mayOpen('child', '/app/shopping')).toBe(false);
		expect(mayOpen('guest', '/app/chores')).toBe(false);
	});
});
