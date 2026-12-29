import { describe, expect, it } from 'vitest';
import {
	dryWindow,
	hourAt,
	inWords,
	nextRain,
	partSummary,
	rainStops,
	stormSay,
	stormSoon,
	type Hour
} from './hourly.js';

/** 48 Stunden ab dem 1.6., mit Regen um 15–17 Uhr und Gewitter am 2.6. um 4 Uhr */
function day(): Hour[] {
	const out: Hour[] = [];
	for (let i = 0; i < 48; i++) {
		const d = i < 24 ? '2027-06-01' : '2027-06-02';
		const h = i % 24;
		const time = `${d}T${String(h).padStart(2, '0')}:00`;
		const wet = d === '2027-06-01' && h >= 15 && h <= 17;
		out.push({
			time,
			temp: 15 + (h > 6 && h < 20 ? 6 : 0),
			rainProb: wet ? 80 : 10,
			rain: wet ? 1.2 : 0,
			code: d === '2027-06-02' && h === 4 ? 95 : wet ? 61 : 1,
			gusts: 20
		});
	}
	return out;
}

describe('Stundenvorhersage', () => {
	const hours = day();
	it('findet Regen zur Stunde und Tageszeit', () => {
		expect(hourAt(hours, '2027-06-01', 16)?.rain).toBe(1.2);
		expect(partSummary(hours, '2027-06-01', 'nachmittags')).toMatchObject({
			maxProb: 80,
			firstWet: { time: '2027-06-01T15:00' }
		});
		expect(partSummary(hours, '2027-06-01', 'morgens')?.firstWet).toBeNull();
		expect(partSummary([], '2027-06-01', 'morgens')).toBeNull();
	});
	it('sagt, wann es anfängt und aufhört', () => {
		expect(nextRain(hours, '2027-06-01T10:20')?.time).toBe('2027-06-01T15:00');
		expect(rainStops(hours, '2027-06-01T10:20')).toBeNull();
		expect(rainStops(hours, '2027-06-01T15:40')).toMatchObject({ time: '2027-06-01T18:00' });
		expect(rainStops(hours.slice(15, 18), '2027-06-01T15:00')).toBe('later');
	});
	it('findet ein Mähfenster mit trockenem Gras', () => {
		expect(dryWindow(hours, '2027-06-01T07:00')).toMatchObject({
			start: { time: '2027-06-01T09:00' },
			end: { time: '2027-06-01T11:00' }
		});
		// Nach dem Regen: 18 Uhr ist trocken, aber das Gras nicht – und 19 Uhr ist zu spät
		expect(dryWindow(hours, '2027-06-01T14:00')?.start.time).toBe('2027-06-02T09:00');
	});
	it('warnt vor Gewitter in den nächsten Stunden', () => {
		expect(stormSoon(hours, '2027-06-01T20:00')).toBeNull();
		const s = stormSoon(hours, '2027-06-02T01:10');
		expect(s).toMatchObject({ kind: 'gewitter', minutes: 170 });
		expect(stormSay(s!)).toBe(
			'Achtung: Gewitter in etwa 3 Stunden, gegen 4 Uhr. Jetzt noch: Gartenmöbel und Sonnenschirm rein, Fenster und Dachfenster zu, Trampolin sichern.'
		);
		expect(inWords(20)).toBe('gleich');
		expect(inWords(70)).toBe('in etwa einer Stunde');
		const windy = hours.map((h) => (h.time === '2027-06-01T12:00' ? { ...h, gusts: 85 } : h));
		expect(stormSoon(windy, '2027-06-01T10:00')?.kind).toBe('sturm');
		const pour = hours.map((h) => (h.time === '2027-06-01T12:00' ? { ...h, rain: 12 } : h));
		expect(stormSoon(pour, '2027-06-01T10:00')?.kind).toBe('starkregen');
	});
});
