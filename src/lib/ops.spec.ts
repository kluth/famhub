import { describe, expect, it } from 'vitest';
import { opsItems, opsLevel, type OpsFacts } from './ops';

const now = new Date('2026-12-27T12:00:00Z');
const base: OpsFacts = { now, update: null, daily: null, adminCount: 2, pushReady: true };

describe('Betriebsampel', () => {
	it('alles gut', () => {
		const items = opsItems({ ...base, daily: { at: new Date('2026-12-27T03:00:00Z') } });
		expect(items).toEqual([]);
		expect(opsLevel(items)).toBe('ok');
	});
	it('Sicherung vor Update fehlgeschlagen', () => {
		const items = opsItems({
			...base,
			update: {
				at: '2026-12-27T10:00:00Z',
				to: '1.4.0',
				backupError: 'pg_dump ist nicht installiert'
			}
		});
		expect(items[0]).toMatchObject({
			key: 'update-backup:2026-12-27T10:00:00Z',
			level: 'warn',
			push: true
		});
		expect(items[0].detail).toContain('pg_dump ist nicht installiert');
	});
	it('tägliche Sicherung fehlt oder ist alt', () => {
		expect(opsItems({ ...base, daily: 'none' })[0].key).toBe('daily-none');
		const stale = opsItems({ ...base, daily: { at: new Date('2026-12-24T12:00:00Z') } });
		expect(stale[0]).toMatchObject({ key: 'daily-stale:2026-12-27', level: 'bad' });
		expect(stale[0].detail).toContain('3 Tage');
		expect(opsLevel(stale)).toBe('bad');
		// 30 Stunden sind noch in Ordnung
		expect(opsItems({ ...base, daily: { at: new Date('2026-12-26T06:00:00Z') } })).toEqual([]);
	});
	it('ein Admin und kein Push: Hinweis ohne Mitteilung', () => {
		const items = opsItems({ ...base, adminCount: 1, pushReady: false });
		expect(items.map((i) => i.key)).toEqual(['one-admin', 'no-push']);
		expect(items.every((i) => !i.push)).toBe(true);
		expect(opsLevel(items)).toBe('warn');
	});
});
