import { describe, expect, it } from 'vitest';
import {
	commuteNotice,
	commuteProblem,
	commuteWindow,
	delayMinutes,
	departureIn,
	filterDepartures,
	inShowWindow,
	leaveIn,
	lineLabel,
	modeIcon,
	parseLines,
	parseStopMatches,
	parseStopTimes,
	upcoming,
	watchedDeparture,
	type Departure
} from './departures';

const NOW = new Date('2026-12-23T06:30:00Z');

function stopTime(over: Record<string, unknown> = {}, place: Record<string, unknown> = {}) {
	return {
		mode: 'BUS',
		realTime: true,
		headsign: 'Schulzentrum',
		routeShortName: '42',
		displayName: 'Bus 42',
		cancelled: false,
		tripCancelled: false,
		routeColor: 'E30613',
		...over,
		place: {
			name: 'Lindenplatz',
			scheduledDeparture: '2026-12-23T06:40:00Z',
			departure: '2026-12-23T06:42:00Z',
			track: null,
			scheduledTrack: '2',
			...place
		}
	};
}

describe('Fahrplan lesen', () => {
	it('Abfahrten mit Echtzeit, Ausfall und Gleis', () => {
		const list = parseStopTimes({
			stopTimes: [
				stopTime(
					{ displayName: 'RE7 (11292)', mode: 'REGIONAL_RAIL', routeColor: null },
					{
						scheduledDeparture: '2026-12-23T06:50:00Z',
						departure: '2026-12-23T06:50:00Z',
						track: '4'
					}
				),
				stopTime(),
				stopTime(
					{ tripCancelled: true },
					{ scheduledDeparture: '2026-12-23T06:45:00Z', departure: null }
				),
				{ place: { departure: 'kaputt' } },
				'Unsinn'
			]
		});
		expect(list.map((d) => d.line)).toEqual(['Bus 42', 'Bus 42', 'RE7']);
		expect(list[0]).toMatchObject({
			headsign: 'Schulzentrum',
			planned: '2026-12-23T06:40:00Z',
			expected: '2026-12-23T06:42:00Z',
			realtime: true,
			cancelled: false,
			track: '2',
			color: '#e30613'
		});
		expect(list[1]).toMatchObject({ cancelled: true, expected: '2026-12-23T06:45:00Z' });
		expect(list[2]).toMatchObject({ track: '4', color: null, mode: 'REGIONAL_RAIL' });
		expect(parseStopTimes(null)).toEqual([]);
	});

	it('Linienname', () => {
		expect(lineLabel('ICE 871', '20')).toBe('ICE 871');
		expect(lineLabel(null, 'S1')).toBe('S1');
		expect(lineLabel('', null)).toBe('?');
		expect(modeIcon('TRAM')).toBe('🚋');
		expect(modeIcon('UFO')).toBe('🚏');
	});

	it('Haltestellen aus der Suche', () => {
		const list = parseStopMatches([
			{
				type: 'STOP',
				id: 'de-DELFI_de:1',
				name: 'Lindenplatz',
				areas: [
					{ name: 'Deutschland', default: false },
					{ name: 'Musterstadt', default: true }
				],
				modes: ['BUS', 7]
			},
			{ type: 'ADDRESS', id: 'x', name: 'Lindenplatz 3' },
			{ type: 'STOP', id: 'de:2', name: 'Bahnhof', areas: [] }
		]);
		expect(list).toEqual([
			{ id: 'de-DELFI_de:1', name: 'Lindenplatz', area: 'Musterstadt', modes: ['BUS'] },
			{ id: 'de:2', name: 'Bahnhof', area: null, modes: [] }
		]);
		expect(parseStopMatches({})).toEqual([]);
	});
});

describe('Filtern und rechnen', () => {
	const list: Departure[] = parseStopTimes({
		stopTimes: [
			stopTime(),
			stopTime({ displayName: 'Bus 7', routeShortName: '7', headsign: 'Hauptbahnhof' }),
			stopTime({ displayName: 'S1', routeShortName: 'S1', headsign: 'Flughafen' })
		]
	});

	it('Linien und Richtung', () => {
		expect(parseLines('42, 7 S1;; ??? 42')).toEqual(['42', '7', 'S1']);
		expect(filterDepartures(list, { lines: ['42'], direction: null }).map((d) => d.line)).toEqual([
			'Bus 42'
		]);
		expect(filterDepartures(list, { lines: ['1'], direction: null })).toEqual([]);
		expect(filterDepartures(list, { lines: ['s1'], direction: null })).toHaveLength(1);
		expect(
			filterDepartures(list, { lines: [], direction: 'hauptbahn' }).map((d) => d.line)
		).toEqual(['Bus 7']);
		expect(filterDepartures(list, { lines: [], direction: null })).toHaveLength(3);
	});

	it('Verspätung, Losgehen, erreichbar', () => {
		const d = list[0];
		expect(delayMinutes(d)).toBe(2);
		expect(leaveIn(d, 5, NOW)).toBe(7);
		expect(leaveIn(d, 15, NOW)).toBe(-3);
		expect(upcoming(list, 5, NOW)).toHaveLength(3);
		expect(upcoming(list, 15, NOW)).toHaveLength(0);
		expect(departureIn(0, '07:42')).toBe('jetzt');
		expect(departureIn(12, '07:42')).toBe('in 12 Min.');
		expect(departureIn(75, '07:42')).toBe('07:42');
	});

	it('Zeitfenster der Startseite, auch über Mitternacht', () => {
		expect(inShowWindow('07:00', '06:30', '08:30')).toBe(true);
		expect(inShowWindow('08:30', '06:30', '08:30')).toBe(false);
		expect(inShowWindow('23:30', '22:00', '01:00')).toBe(true);
		expect(inShowWindow('12:00', '22:00', '01:00')).toBe(false);
	});
});

describe('Pendel-Hinweis', () => {
	const TZ = 'Europe/Berlin';
	const dep = (planned: string, expected = planned, over: Partial<Departure> = {}): Departure => ({
		line: 'Bus 42',
		headsign: 'Schulzentrum',
		mode: 'BUS',
		planned: `2026-12-23T${planned}:00+01:00`,
		expected: `2026-12-23T${expected}:00+01:00`,
		realtime: true,
		cancelled: false,
		track: null,
		color: null,
		...over
	});

	it('findet die eigene Verbindung und schaut nur werktags in der Stunde davor', () => {
		const list = [dep('07:32'), dep('07:41'), dep('07:52')];
		expect(watchedDeparture(list, '07:42', TZ)).toBe(list[1]);
		expect(watchedDeparture(list, '07:46', TZ)).toBeNull();
		expect(commuteWindow('07:42', '06:42', 3)).toBe(true);
		expect(commuteWindow('07:42', '06:41', 3)).toBe(false);
		expect(commuteWindow('07:42', '07:43', 3)).toBe(false);
		expect(commuteWindow('07:42', '07:00', 6)).toBe(false);
	});

	it('Ausfall und Verspätung ab fünf Minuten', () => {
		expect(commuteProblem(dep('07:42', '07:44'))).toBeNull();
		expect(commuteProblem(dep('07:42', '07:47'))).toBe('late');
		expect(commuteProblem(dep('07:42', '07:42', { cancelled: true }))).toBe('cancelled');
	});

	it('sagt die nächste Verbindung und ob es zur Schule reicht', () => {
		const watched = dep('07:42', '07:42', { cancelled: true });
		expect(
			commuteNotice({
				stop: 'Schulbus',
				watched,
				problem: 'cancelled',
				later: [watched, dep('07:52', '07:53')],
				timeZone: TZ,
				rideMinutes: 10,
				school: [
					{ name: 'Ben', start: '08:00' },
					{ name: 'Lina', start: '08:30' }
				]
			})
		).toEqual({
			title: '🚫 Schulbus: Verbindung fällt aus',
			body: 'Bus 42 um 7:42 Uhr fällt aus. Nächste: Bus 42 um 7:53 Uhr. Ben wäre erst um 8:03 Uhr an der Schule – Unterricht ab 8:00 Uhr.'
		});
		expect(
			commuteNotice({
				stop: 'Lindenplatz',
				watched: dep('07:42', '07:49'),
				problem: 'late',
				later: [],
				timeZone: TZ
			})
		).toEqual({
			title: '⏱️ Lindenplatz: Verbindung verspätet',
			body: 'Bus 42 um 7:42 Uhr kommt 7 Min. später (7:49 Uhr).'
		});
		expect(
			commuteNotice({ stop: 'X', watched, problem: 'cancelled', later: [], timeZone: TZ }).body
		).toBe('Bus 42 um 7:42 Uhr fällt aus.');
	});
});
