import { describe, expect, it } from 'vitest';
import { median, restockDue, rhythmText, seasonOf } from './restock.js';

const day = (n: number, hour = 10) => new Date(Date.UTC(2026, 0, 1 + n, hour));

describe('restockDue', () => {
	const now = day(20);

	it('schlägt einen Artikel vor, wenn sein üblicher Abstand um ist', () => {
		const out = restockDue(
			[{ key: 'milch', name: 'Milch', boughtAt: [day(4), day(8), day(12), day(16)] }],
			{
				now
			}
		);
		expect(out).toEqual([{ key: 'milch', name: 'Milch', everyDays: 4, sinceDays: 4 }]);
	});

	it('braucht mindestens drei Kauftage – mehrere am selben Tag zählen einmal', () => {
		const sameDay = [day(10, 8), day(10, 18), day(15)];
		expect(restockDue([{ key: 'a', name: 'A', boughtAt: sameDay }], { now })).toEqual([]);
		expect(
			restockDue([{ key: 'a', name: 'A', boughtAt: [...sameDay, day(5)] }], { now })
		).toHaveLength(1);
	});

	it('wartet, bis 90 % des Abstands vorbei sind', () => {
		const h = [{ key: 'b', name: 'Brot', boughtAt: [day(0), day(10), day(11)] }];
		// Abstände 10 und 1 → Median 5.5 → 6 Tage; seit Tag 11 sind es 9 Tage
		expect(restockDue(h, { now })[0]?.everyDays).toBe(6);
		const recent = [{ key: 'm', name: 'Mehl', boughtAt: [day(0), day(10), day(20)] }];
		expect(restockDue(recent, { now: day(28) })).toEqual([]);
		expect(restockDue(recent, { now: day(29) })).toHaveLength(1);
	});

	it('lässt Artikel weg, die offenbar nicht mehr gekauft werden', () => {
		const h = [{ key: 'x', name: 'X', boughtAt: [day(0), day(2), day(4)] }];
		expect(restockDue(h, { now: day(12) })).toHaveLength(1);
		expect(restockDue(h, { now: day(13) })).toEqual([]);
	});

	it('überspringt Offenes und Zurückgestellte, sortiert nach Dringlichkeit', () => {
		const h = [
			{ key: 'a', name: 'Äpfel', boughtAt: [day(10), day(14), day(18)] },
			{ key: 'b', name: 'Butter', boughtAt: [day(2), day(6), day(10)] },
			{ key: 'c', name: 'Cola', boughtAt: [day(4), day(8), day(12)] }
		];
		expect(restockDue(h, { now: day(22) }).map((s) => s.key)).toEqual(['b', 'c', 'a']);
		expect(restockDue(h, { now: day(22), skip: new Set(['c']) }).map((s) => s.key)).toEqual([
			'b',
			'a'
		]);
		expect(restockDue(h, { now: day(22), limit: 1 }).map((s) => s.key)).toEqual(['b']);
	});

	it('gleich dringend: alphabetisch', () => {
		const h = [
			{ key: 'z', name: 'Zucker', boughtAt: [day(2), day(6), day(10)] },
			{ key: 'e', name: 'Eier', boughtAt: [day(2), day(6), day(10)] }
		];
		expect(restockDue(h, { now }).map((s) => s.name)).toEqual(['Eier', 'Zucker']);
	});

	it('rechnet Tage in der Ortszeit', () => {
		// 23:30 UTC ist in Berlin (Winter, +1 h) schon der nächste Tag
		const late = (n: number) => new Date(Date.UTC(2026, 0, 1 + n, 23, 30));
		const h = [{ key: 'k', name: 'Kaffee', boughtAt: [late(0), late(3), late(6)] }];
		const utc = restockDue(h, { now: day(10, 12) });
		const berlin = restockDue(h, { now: day(10, 12), offsetMs: 3_600_000 });
		expect(utc[0].sinceDays).toBe(4);
		expect(berlin[0].sinceDays).toBe(3);
	});

	it('ein Abstand unter einem Tag zählt als ein Tag', () => {
		const h = [{ key: 'b', name: 'Brötchen', boughtAt: [day(17), day(18), day(19)] }];
		expect(restockDue(h, { now })[0]).toMatchObject({ everyDays: 1, sinceDays: 1 });
	});
});

describe('median', () => {
	it('mittlerer Wert bzw. Mittel der beiden mittleren', () => {
		expect(median([5, 1, 3])).toBe(3);
		expect(median([4, 1, 3, 10])).toBe(3.5);
	});
});

describe('rhythmText', () => {
	it('liest sich natürlich', () => {
		expect(rhythmText(1)).toBe('jeden Tag');
		expect(rhythmText(4)).toBe('alle 4 Tage');
		expect(rhythmText(7)).toBe('jede Woche');
		expect(rhythmText(14)).toBe('alle 2 Wochen');
		expect(rhythmText(63)).toBe('alle 63 Tage');
	});
});

describe('Saison im Nachkauf (JA-20)', () => {
	const at = (iso: string) => new Date(`${iso}T10:00:00Z`);
	it('kennt Saisonartikel', () => {
		expect(seasonOf('Sonnencreme LSF 50')?.label).toBe('Sommer');
		expect(seasonOf('Lebkuchen')?.label).toBe('Advent');
		expect(seasonOf('Scheibenenteiser')?.label).toBe('Winter');
		expect(seasonOf('Milch')).toBeNull();
	});
	it('außerhalb der Saison kein Vorschlag, auch bei fälligem Rhythmus', () => {
		const h = {
			key: 'sonnencreme',
			name: 'Sonnencreme',
			boughtAt: [at('2026-09-01'), at('2026-09-11'), at('2026-09-21')]
		};
		expect(restockDue([h], { now: at('2026-10-01') })).toEqual([]);
		expect(restockDue([h], { now: at('2026-09-30') })).toHaveLength(1);
	});
	it('zu Saisonbeginn einmal erinnern, mit × bis Saisonende weg', () => {
		const h = { key: 'sonnencreme', name: 'Sonnencreme', boughtAt: [at('2026-07-20')] };
		expect(restockDue([h], { now: at('2027-03-30') })).toEqual([]);
		const [s] = restockDue([h], { now: at('2027-04-02') });
		expect(s).toMatchObject({ key: 'sonnencreme', season: 'wieder Sommer-Saison', everyDays: 0 });
		expect(restockDue([h], { now: at('2027-04-02'), skip: new Set(['sonnencreme']) })).toEqual([]);
		// Kürzlich gekauft: kein Saisonstart
		expect(restockDue([h], { now: at('2026-08-20') })).toEqual([]);
		expect(rhythmText(0)).toBe('zur Saison');
	});
});
