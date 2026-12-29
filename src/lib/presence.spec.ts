import { describe, expect, it } from 'vitest';
import {
	FaceTracks,
	presenceOf,
	STRANGER_GAP,
	STRANGER_WINDOW_MS,
	usableFace,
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
		expect(t.update(round, 2000).strangers).toBe(false);
		const p = t.update(round, 4000);
		expect(p.members).toEqual(['ben', 'lina']);
		expect(p.near).toBe('ben');
		expect(p.strangers).toBe(true);
	});
	it('ein, zwei Unbekannte reichen nicht', () => {
		const t = new PresenceTracker();
		expect(t.update([{ memberId: null, near: false }], 0).strangers).toBe(false);
		expect(t.update([{ memberId: null, near: false }], 3000).strangers).toBe(false);
		// Zu lange her: zählt nicht mehr
		expect(t.update([{ memberId: null, near: false }], 3000 + STRANGER_WINDOW_MS).strangers).toBe(
			false
		);
	});
	it('„Familie, nicht sicher wer“ ist nie fremd', () => {
		const t = new PresenceTracker();
		for (let i = 0; i < 6; i++) {
			expect(t.update([{ memberId: null, near: true, unsure: true }], i * 3000)).toMatchObject({
				strangers: false,
				members: []
			});
		}
	});
	it('ein erkanntes Bild löscht schlechte Bilder davor', () => {
		const t = new PresenceTracker();
		const stranger = [{ memberId: null, near: true }];
		t.update(stranger, 0);
		t.update(stranger, 3000);
		t.update([{ memberId: 'papa', near: true }], 6000);
		expect(t.update(stranger, 9000).strangers).toBe(false);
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

describe('Gesichter für „Wer ist im Raum?“', () => {
	const face = (x: number, e: number, extra = {}) => ({
		embedding: [e],
		box: [x, 100, 160, 160] as [number, number, number, number],
		width: 640,
		score: 0.9,
		...extra
	});
	it('nur brauchbare Bilder', () => {
		expect(usableFace(face(100, 1))).toBe(true);
		expect(usableFace({ ...face(100, 1), box: [0, 0, 40, 40] })).toBe(false);
		expect(usableFace(face(100, 1, { score: 0.4 }))).toBe(false);
		expect(usableFace(face(100, 1, { yaw: 0.9 }))).toBe(false);
		expect(usableFace(face(100, 1, { real: 0.1 }))).toBe(false);
	});
	it('sammelt je Gesicht die letzten Bilder', () => {
		const t = new FaceTracks();
		t.update([face(100, 1), face(400, 9)], 0);
		t.update([face(410, 8), face(110, 2)], 3000);
		const [a, b] = t.update([face(120, 3), face(420, 7)], 6000);
		expect(a.vectors).toEqual([[1], [2], [3]]);
		expect(b.vectors).toEqual([[9], [8], [7]]);
		// Lange weg: neu
		expect(t.update([face(120, 4)], 30_000)[0].vectors).toEqual([[4]]);
	});
	it('knapp unter der Schwelle oder unsicher: Familie, nicht fremd', () => {
		expect(presenceOf({ ok: true, memberId: 'papa' }, 0.6)).toEqual({
			memberId: 'papa',
			unsure: false
		});
		expect(presenceOf({ ok: false, reason: 'unsure', score: 0.7 }, 0.6).unsure).toBe(true);
		expect(
			presenceOf({ ok: false, reason: 'unknown', score: 0.6 - STRANGER_GAP }, 0.6).unsure
		).toBe(true);
		expect(presenceOf({ ok: false, reason: 'unknown', score: 0.3 }, 0.6)).toEqual({
			memberId: null,
			unsure: false
		});
		expect(presenceOf({ ok: false, reason: 'no-profiles', score: 0 }, 0.6).unsure).toBe(true);
	});
});
