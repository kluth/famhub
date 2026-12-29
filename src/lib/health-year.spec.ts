import { describe, expect, it } from 'vitest';
import {
	addMonthsDay,
	fluDue,
	hayfeverLevel,
	healthSheet,
	parseSteps,
	routineChecks,
	tickCheckToday,
	tickChecks
} from './health-year';

describe('Vorsorge für alle', () => {
	it('rechnet Monate um, auch am Monatsende', () => {
		expect(addMonthsDay('2026-01-31', 1)).toBe('2026-02-28');
		expect(addMonthsDay('2026-08-15', 6)).toBe('2027-02-15');
		expect(addMonthsDay('2024-02-29', 36)).toBe('2027-02-28');
	});
	it('zeigt nur, was zum Alter passt', () => {
		const kid = routineChecks('2020-05-01', {}, '2026-06-01').map((c) => c.code);
		expect(kid).toEqual(['zahn']);
		const adult = routineChecks('1990-03-01', {}, '2026-06-01').map((c) => c.code);
		expect(adult).toEqual(['zahn', 'checkup', 'haut']);
		const older = routineChecks('1960-03-01', {}, '2026-06-01').map((c) => c.code);
		expect(older).toEqual(['zahn', 'checkup', 'haut', 'augen']);
		// Ohne Geburtstag: alles anbieten
		expect(routineChecks(null, {}, '2026-06-01')).toHaveLength(4);
	});
	it('kennt fällig, bald und erledigt', () => {
		const [zahn] = routineChecks('1985-03-01', { zahn: '2025-12-01' }, '2026-06-01');
		expect(zahn).toMatchObject({ state: 'due', dueOn: '2026-06-01', lastOn: '2025-12-01' });
		const [soon] = routineChecks('1985-03-01', { zahn: '2025-12-20' }, '2026-06-01');
		expect(soon.state).toBe('soon');
		const [ok] = routineChecks('1985-03-01', { zahn: '2026-05-01' }, '2026-06-01');
		expect(ok.state).toBe('ok');
		expect(routineChecks('1985-03-01', {}, '2026-06-01')[0].state).toBe('never');
	});
});

describe('Grippe-Impfung im Herbst', () => {
	it('nur im Oktober und November, ab 60 oder eingeschaltet', () => {
		expect(fluDue('1950-01-01', false, null, '2026-10-05')).toBe(true);
		expect(fluDue('1950-01-01', false, null, '2026-09-30')).toBe(false);
		expect(fluDue('1990-01-01', false, null, '2026-10-05')).toBe(false);
		expect(fluDue('1990-01-01', true, null, '2026-11-05')).toBe(true);
		expect(fluDue(null, false, null, '2026-10-05')).toBe(false);
	});
	it('diese Saison schon geimpft', () => {
		expect(fluDue('1950-01-01', false, '2026-09-20', '2026-10-05')).toBe(false);
		expect(fluDue('1950-01-01', false, '2025-10-20', '2026-10-05')).toBe(true);
	});
});

describe('Zeckenstich', () => {
	it('Nachschau nach 7, 14 und 28 Tagen', () => {
		expect(tickChecks('2026-06-01')).toEqual(['2026-06-08', '2026-06-15', '2026-06-29']);
		expect(tickCheckToday('2026-06-01', '2026-06-15')).toBe(2);
		expect(tickCheckToday('2026-06-01', '2026-06-16')).toBeNull();
	});
});

describe('Pollen- und Hitzetage', () => {
	it('liest Schritte zeilenweise', () => {
		expect(parseSteps('- Haare waschen\n\n• Fenster zu \n')).toEqual([
			'Haare waschen',
			'Fenster zu'
		]);
		expect(parseSteps('')).toEqual([]);
		expect(parseSteps(Array.from({ length: 12 }, (_, i) => `S${i}`).join('\n'))).toHaveLength(8);
	});
	it('erkennt Heuschnupfen-Einträge', () => {
		expect(hayfeverLevel('Heuschnupfen stark')).toBe(3);
		expect(hayfeverLevel('Heuschnupfen leicht · Augen')).toBe(1);
		expect(hayfeverLevel('Husten')).toBeNull();
		expect(hayfeverLevel(null)).toBeNull();
	});
});

describe('Gesundheitsbogen', () => {
	it('fasst alles zusammen', () => {
		const text = healthSheet({
			name: 'Ben',
			birthday: '2016-04-03',
			allergies: ['Birke', 'Erdnüsse'],
			healthNotes: 'Asthma-Spray im Rucksack',
			medications: [{ name: 'Salbutamol', dose: '2 Hübe', times: [], asNeeded: true }],
			vaccinations: [
				{ name: 'Tetanus', givenOn: '2022-05-10' },
				{ name: 'Grippe', givenOn: null }
			],
			contacts: [{ name: 'Mama', phone: '0170 1234567', kind: 'parent' }]
		});
		expect(text).toContain('Gesundheitsbogen Ben');
		expect(text).toContain('Geboren: 03.04.2016');
		expect(text).toContain('Allergien: Birke, Erdnüsse');
		expect(text).toContain('– Salbutamol (2 Hübe): bei Bedarf');
		expect(text).toContain('– Tetanus: 10.05.2022');
		expect(text).not.toContain('Grippe');
		expect(text).toContain('– Mama: 0170 1234567');
	});
	it('ohne Angaben', () => {
		const text = healthSheet({
			name: 'Mia',
			birthday: null,
			allergies: [],
			healthNotes: null,
			medications: [],
			vaccinations: [],
			contacts: []
		});
		expect(text).toContain('Allergien: keine bekannt');
		expect(text).toContain('– siehe Impfpass');
		expect(text).toContain('– bitte ergänzen');
	});
});
