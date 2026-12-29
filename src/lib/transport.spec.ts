import { describe, expect, it } from 'vitest';
import { isTransportMode, modeHint, modeItems, modeOn } from './transport';

const day = (code: number, tempMin = 8, precipitationProbability = 0) => ({
	code,
	tempMin,
	tempMax: tempMin + 5,
	precipitationProbability
});

describe('Verkehrsmittel je Tag (P21c)', () => {
	it('liest den Wochentag', () => {
		const modes = ['bike', 'bus', '', 'foot', 'car', '', ''];
		expect(modeOn(modes, '2027-01-11')).toBe('bike'); // Montag
		expect(modeOn(modes, '2027-01-12')).toBe('bus');
		expect(modeOn(modes, '2027-01-13')).toBeNull();
		expect(modeOn([], '2027-01-11')).toBeNull();
		expect(isTransportMode('rocket')).toBe(false);
		expect(isTransportMode('toString')).toBe(false);
	});
	it('packt Helm, Regenhose oder Fahrkarte ein', () => {
		expect(modeItems('bike', day(0)).map((i) => i.item)).toEqual(['Helm']);
		expect(modeItems('scooter', day(61)).map((i) => i.item)).toEqual(['Helm', 'Regenhose']);
		expect(modeItems('bike', day(0, 5, 70)).map((i) => i.key)).toEqual([
			'mode:helmet',
			'mode:rainpants'
		]);
		expect(modeItems('bus', null).map((i) => i.item)).toEqual(['Fahrkarte']);
		expect(modeItems('foot', day(61))).toEqual([]);
		expect(modeItems(null, day(61))).toEqual([]);
	});
	it('rät bei schlechtem Wetter vom Rad ab', () => {
		expect(modeHint('bike', day(61))).toBe('Heute lieber Bus oder zu Fuß – es regnet.');
		expect(modeHint('bike', day(73))).toBe('Heute lieber Bus oder zu Fuß – es schneit.');
		expect(modeHint('scooter', day(0, -2))).toBe(
			'Heute lieber Bus oder zu Fuß – es kann glatt sein.'
		);
		expect(modeHint('bike', day(0))).toBeNull();
		expect(modeHint('bus', day(61))).toBeNull();
		expect(modeHint('bike', null)).toBeNull();
	});
});
