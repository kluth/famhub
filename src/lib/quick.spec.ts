import { describe, expect, it } from 'vitest';
import { quickItems, type QuickInput } from './quick.js';

const base: QuickInput = { now: '12:00', babysitter: null, morning: null, evening: [], ampel: [] };
const keys = (input: Partial<QuickInput>) => quickItems({ ...base, ...input }).map((i) => i.key);

describe('quickItems', () => {
	it('ist leer, wenn nichts dran ist', () => {
		expect(quickItems(base)).toEqual([]);
	});

	it('Morgen-Fahrplan: im Fenster, danach noch eine Stunde „vorhin“', () => {
		const morning = { from: '06:50', until: '07:45', leaveAt: '07:35' };
		expect(keys({ now: '06:49', morning })).toEqual([]);
		expect(quickItems({ ...base, now: '06:50', morning })[0]).toMatchObject({
			key: 'morning',
			detail: 'los um 07:35',
			href: '/kiosk?show=morning',
			recent: false
		});
		expect(quickItems({ ...base, now: '08:44', morning })[0]).toMatchObject({
			detail: 'los um 07:35',
			recent: true
		});
		expect(keys({ now: '08:45', morning })).toEqual([]);
	});

	it('Abendroutine: Stand je Kind, fertige mit Haken', () => {
		const evening = [
			{ name: 'Lina', from: '18:45', until: '20:00', total: 3, done: 1 },
			{ name: 'Ben', from: '19:15', until: '20:30', total: 2, done: 2 }
		];
		expect(keys({ now: '18:44', evening })).toEqual([]);
		expect(quickItems({ ...base, now: '18:50', evening })[0]).toMatchObject({
			key: 'evening',
			detail: 'Lina 1/3',
			href: '/kiosk?show=evening',
			recent: false
		});
		expect(quickItems({ ...base, now: '20:10', evening })[0]).toMatchObject({
			detail: 'Lina 1/3 · Ben ✓',
			recent: false
		});
		// Lina ist vorbei, Ben nicht: insgesamt noch „jetzt“; dann beide vorhin
		expect(quickItems({ ...base, now: '20:40', evening })[0]).toMatchObject({ recent: true });
		expect(quickItems({ ...base, now: '21:00', evening })[0].detail).toBe('Ben ✓');
		expect(keys({ now: '21:30', evening })).toEqual([]);
	});

	it('Babysitter immer, Ampel nur grün und vormittags', () => {
		expect(quickItems({ ...base, babysitter: { until: '22:00' } })[0]).toMatchObject({
			key: 'babysitter',
			detail: 'bis 22:00',
			href: '/kiosk'
		});
		const ampel = [
			{ name: 'Lina', state: 'green' as const, wake: '06:30' },
			{ name: 'Ben', state: 'green' as const, wake: '06:30' },
			{ name: 'Tom', state: 'yellow' as const, wake: '07:00' }
		];
		expect(quickItems({ ...base, now: '06:40', ampel })[0]).toMatchObject({
			key: 'ampel',
			detail: 'Lina und Ben: aufstehen!',
			href: '/kiosk/ampel'
		});
		expect(keys({ now: '06:40', ampel: [ampel[2]] })).toEqual([]);
	});

	it('Reihenfolge: Babysitter, Morgen, Abend, Ampel', () => {
		expect(
			keys({
				now: '07:00',
				babysitter: { until: '09:00' },
				morning: { from: '06:30', until: '08:00', leaveAt: '07:50' },
				evening: [{ name: 'Lina', from: '06:00', until: '08:00', total: 1, done: 0 }],
				ampel: [{ name: 'Lina', state: 'green', wake: '06:30' }]
			})
		).toEqual(['babysitter', 'morning', 'evening', 'ampel']);
	});
});
