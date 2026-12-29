import { describe, expect, it } from 'vitest';
import { basketDay, isTripScreen, tripPhase, welcomeLines } from './trip';

describe('Wir sind verreist (P16)', () => {
	const trip = { fromDay: '2027-07-10', toDay: '2027-07-24' };

	it('kennt die Phasen: geplant, weg, Rückkehrtag, vorbei', () => {
		expect(tripPhase(trip, '2027-07-09')).toBe('planned');
		expect(tripPhase(trip, '2027-07-10')).toBe('away');
		expect(tripPhase(trip, '2027-07-23')).toBe('away');
		expect(tripPhase(trip, '2027-07-24')).toBe('welcome');
		expect(tripPhase(trip, '2027-07-25')).toBe('over');
	});

	it('Rückkehr-Korb am Tag vor der Rückkehr, nie vor der Abreise', () => {
		expect(basketDay(trip)).toBe('2027-07-23');
		expect(basketDay({ fromDay: '2027-07-10', toDay: '2027-07-11' })).toBe('2027-07-10');
		expect(basketDay({ fromDay: '2027-07-10', toDay: '2027-07-10' })).toBe('2027-07-10');
	});

	it('nur bekannte Bildschirme', () => {
		expect(isTripScreen('off')).toBe(true);
		expect(isTripScreen('hell')).toBe(false);
	});

	it('Willkommen zurück fasst zusammen', () => {
		expect(
			welcomeLines({
				sitter: [
					{ name: 'Frau Berg', count: 6, photos: 2 },
					{ name: 'Herr Klein', count: 0, photos: 0 }
				],
				events: [
					{ title: 'Schwimmen', when: 'heute', time: '16:00' },
					{ title: 'Elternabend', when: 'morgen', time: null }
				],
				wasteTomorrow: 'Restmüll',
				basket: 5,
				schoolTomorrow: true
			})
		).toEqual([
			'Frau Berg hat 6× nach dem Rechten geschaut, 2 Fotos',
			'5 Artikel aus dem Rückkehr-Korb auf der Einkaufsliste',
			'Heute noch: 16:00 Schwimmen',
			'Morgen: Elternabend',
			'Heute Abend Tonne raus: Restmüll',
			'Morgen ist wieder Schule bzw. Kita'
		]);
		expect(
			welcomeLines({
				sitter: [{ name: 'Oma', count: 1, photos: 1 }],
				events: [],
				wasteTomorrow: null,
				basket: 1,
				schoolTomorrow: false
			})
		).toEqual([
			'Oma hat 1× nach dem Rechten geschaut, ein Foto',
			'Ein Artikel aus dem Rückkehr-Korb auf der Einkaufsliste'
		]);
	});
});
