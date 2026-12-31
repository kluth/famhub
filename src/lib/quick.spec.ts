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

	it('Morgenroutine starten: tagsüber, solange kein Morgen läuft', () => {
		const morningKids = ['Lina', 'Ben'];
		expect(quickItems({ ...base, now: '15:00', morningKids })[0]).toMatchObject({
			key: 'morningStart',
			detail: 'Lina und Ben: Fahrplan und Mitbringliste jetzt',
			href: '/kiosk?show=morning-start'
		});
		expect(keys({ now: '04:59', morningKids })).toEqual([]);
		expect(keys({ now: '21:00', morningKids })).toEqual([]);
		expect(keys({ now: '15:00', morningKids: [] })).toEqual([]);
		// Läuft der Morgen (auch von Hand gestartet), gibt es nur den Fahrplan
		const morning = { from: '14:30', until: '15:25', leaveAt: '15:15' };
		expect(keys({ now: '15:00', morning, morningKids })).toEqual(['morning']);
	});

	it('Abendroutine: Stand je Kind, fertige mit Haken', () => {
		const evening = [
			{ name: 'Lina', from: '18:45', until: '20:00', total: 3, done: 1 },
			{ name: 'Ben', from: '19:15', until: '20:30', total: 2, done: 2 }
		];
		// Vorher: früher starten anbieten (bis 4 Stunden vorher)
		expect(keys({ now: '18:44', evening })).toEqual(['eveningEarly']);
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

	it('Abendroutine früher: „schon müde?“ bis 4 Stunden vorher, nur nachmittags', () => {
		const evening = [
			{ name: 'Lina', from: '18:45', until: '20:00', total: 3, done: 0 },
			{ name: 'Ben', from: '19:15', until: '20:30', total: 2, done: 0 }
		];
		expect(keys({ now: '14:00', evening })).toEqual([]);
		expect(quickItems({ ...base, now: '16:00', evening })[0]).toMatchObject({
			key: 'eveningEarly',
			detail: 'Lina und Ben schon müde?',
			href: '/kiosk?show=evening-early'
		});
		// Lina läuft schon (früher gestartet: from ist dann jetzt), Ben noch nicht
		const started = [{ ...evening[0], from: '17:30', early: true }, evening[1]];
		expect(keys({ now: '17:40', evening: started })).toEqual(['evening', 'eveningEarly']);
		expect(quickItems({ ...base, now: '17:40', evening: started })[1].detail).toBe(
			'Ben schon müde?'
		);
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

	it('Timer: verkleinert mit Restzeit, öffnet sich auf dem Tablet', () => {
		expect(quickItems({ ...base, timer: { label: 'Zähneputzen', seconds: 95 } })[0]).toEqual({
			key: 'timer',
			icon: '⏱️',
			title: 'Timer: Zähneputzen',
			detail: 'noch 1:35 Min.',
			href: null,
			recent: false
		});
		expect(quickItems({ ...base, timer: { label: '', seconds: 9 } })[0]).toMatchObject({
			title: 'Timer',
			detail: 'noch 9 s'
		});
	});

	it('Medizin: offen, ab 30 Min. vorher bis 2 Std. danach', () => {
		const doses = [
			{ name: 'Ibuprofen', dose: '5 ml', who: 'Lina', time: '08:00', given: false },
			{ name: 'Vitamin D', dose: null, who: 'Ben', time: '08:00', given: true },
			{ name: 'Antibiotikum', dose: null, who: 'Ben', time: '14:00', given: false }
		];
		expect(keys({ now: '07:29', doses })).toEqual([]);
		expect(quickItems({ ...base, now: '07:30', doses })[0]).toMatchObject({
			key: 'doses',
			detail: 'Ibuprofen 5 ml für Lina um 08:00',
			href: '/kiosk/health'
		});
		expect(keys({ now: '10:00', doses })).toEqual(['doses']);
		expect(keys({ now: '10:01', doses })).toEqual([]);
		expect(quickItems({ ...base, now: '13:45', doses })[0].detail).toBe(
			'Antibiotikum für Ben um 14:00'
		);
	});

	it('Medizin ohne Anmeldung: nur Uhrzeit, kein Mittel und keine Person', () => {
		const doses = [
			{ name: 'Fiebersaft', dose: '5 ml', who: 'Ben', time: '08:00', given: false },
			{ name: 'Antibiotikum', dose: null, who: 'Lina', time: '08:15', given: false }
		];
		const item = quickItems({ ...base, now: '08:00', doses, discreet: true })[0];
		expect(item).toMatchObject({ key: 'doses', title: 'Medizin', detail: 'um 08:00, 08:15' });
		expect(item.detail).not.toMatch(/Fiebersaft|Ben|Lina/);
	});

	it('Reihenfolge: Timer, Medizin, Babysitter, Morgen, Abend, Ampel', () => {
		expect(
			keys({
				now: '07:00',
				timer: { label: 'Zähne', seconds: 60 },
				doses: [{ name: 'Saft', dose: null, who: 'Lina', time: '07:00', given: false }],
				babysitter: { until: '09:00' },
				morning: { from: '06:30', until: '08:00', leaveAt: '07:50' },
				evening: [{ name: 'Lina', from: '06:00', until: '08:00', total: 1, done: 0 }],
				ampel: [{ name: 'Lina', state: 'green', wake: '06:30' }]
			})
		).toEqual(['timer', 'doses', 'babysitter', 'morning', 'evening', 'ampel']);
	});
});
