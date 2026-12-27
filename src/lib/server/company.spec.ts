import { describe, expect, it, vi } from 'vitest';

vi.mock('./db/index.js', () => ({ db: {} }));
vi.mock('./events.js', () => ({ publish: () => {} }));

const { companyMode, companyUntil } = await import('./company.js');

const family = { timezone: 'Europe/Berlin' };
// 27.12.2026, 15:00 in Berlin (Winterzeit: UTC+1)
const now = new Date('2026-12-27T14:00:00Z');

describe('companyUntil', () => {
	it('Besuch ohne Angabe: drei Stunden', () => {
		expect(companyUntil('visitors', family, {}, now).toISOString()).toBe(
			'2026-12-27T17:00:00.000Z'
		);
	});
	it('Party ohne Angabe: bis 1 Uhr nachts', () => {
		expect(companyUntil('party', family, {}, now).toISOString()).toBe('2026-12-28T00:00:00.000Z');
	});
	it('Uhrzeit heute, schon vorbei = morgen', () => {
		expect(companyUntil('visitors', family, { time: '18:30' }, now).toISOString()).toBe(
			'2026-12-27T17:30:00.000Z'
		);
		expect(companyUntil('visitors', family, { time: '09:00' }, now).toISOString()).toBe(
			'2026-12-28T08:00:00.000Z'
		);
	});
	it('Dauer in Stunden, höchstens 24', () => {
		expect(companyUntil('visitors', family, { hours: 2 }, now).toISOString()).toBe(
			'2026-12-27T16:00:00.000Z'
		);
		expect(companyUntil('party', family, { hours: 99 }, now).getTime() - now.getTime()).toBe(
			24 * 60 * 60_000
		);
	});
});

describe('companyMode', () => {
	it('Party geht vor Besuch, Abgelaufenes zählt nicht', () => {
		const later = new Date(now.getTime() + 60_000);
		const earlier = new Date(now.getTime() - 60_000);
		expect(companyMode({ visitorsUntil: later, partyUntil: later }, now)?.mode).toBe('party');
		expect(companyMode({ visitorsUntil: later, partyUntil: earlier }, now)?.mode).toBe('visitors');
		expect(companyMode({ visitorsUntil: earlier, partyUntil: null }, now)).toBeNull();
	});
});
