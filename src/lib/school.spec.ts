import { describe, expect, it } from 'vitest';
import {
	changeText,
	isUnusual,
	isUntisServer,
	careOn,
	lessonFromUntis,
	lessonsFromUntis,
	manualLessons,
	parseUntisUrl,
	planLooksEmpty,
	periodNumber,
	schoolDay,
	schoolDayText,
	schoolWeekStart,
	schoolYearStart,
	toUntisDate,
	untisDay,
	untisTime,
	type UntisPeriod,
	type UntisTimegrid
} from './school';

// Mittwoch, 23.12.2026 → WebUntis-Wochentag 4
const GRID: UntisTimegrid = [
	{
		day: 4,
		timeUnits: [
			{ name: '1', startTime: 800, endTime: 845 },
			{ name: '2', startTime: 850, endTime: 935 },
			{ name: '3', startTime: 955, endTime: 1040 },
			{ name: '4', startTime: 1045, endTime: 1130 },
			{ name: '5', startTime: 1145, endTime: 1230 },
			{ name: 'Mittag', startTime: 1230, endTime: 1315 }
		]
	}
];

const p = (over: Partial<UntisPeriod> & { id: number; startTime: number; endTime: number }) =>
	({
		date: 20261223,
		su: [{ id: 1, name: 'M', longname: 'Mathematik' }],
		ro: [{ id: 1, name: 'A3' }],
		te: [{ id: 1, name: 'Mül' }],
		...over
	}) satisfies UntisPeriod;

describe('Umrechnung', () => {
	it('Zeiten und Tage', () => {
		expect(untisTime(745)).toBe('07:45');
		expect(untisTime(1305)).toBe('13:05');
		expect(untisDay(20261223)).toBe('2026-12-23');
		expect(toUntisDate('2026-01-05')).toBe(20260105);
	});

	it('Stundennummer aus dem Raster', () => {
		expect(periodNumber(GRID, '2026-12-23', 955)).toBe(3);
		expect(periodNumber(GRID, '2026-12-23', 1230)).toBeNull();
		expect(periodNumber(GRID, '2026-12-24', 955)).toBeNull();
	});
});

describe('Stunden aus WebUntis', () => {
	it('normale Stunde', () => {
		const l = lessonFromUntis(p({ id: 7, startTime: 800, endTime: 845 }), GRID);
		expect(l).toMatchObject({
			key: '7-0800',
			day: '2026-12-23',
			start: '08:00',
			end: '08:45',
			period: 1,
			subject: 'M',
			subjectLong: 'Mathematik',
			room: 'A3',
			teacher: 'Mül',
			status: 'normal',
			note: null
		});
	});

	it('Ausfall, Vertretung, Raumänderung und Text', () => {
		const cancelled = lessonFromUntis(
			p({ id: 1, startTime: 955, endTime: 1040, code: 'cancelled', substText: ' Lehrer  krank ' }),
			GRID
		);
		expect(cancelled.status).toBe('cancelled');
		expect(cancelled.note).toBe('Lehrer krank');
		const room = lessonFromUntis(
			p({
				id: 2,
				startTime: 1045,
				endTime: 1130,
				ro: [{ id: 2, name: 'B12', orgid: 1, orgname: 'A3' }]
			}),
			GRID
		);
		expect(room.status).toBe('changed');
		expect(room.note).toBe('Raum B12 statt A3');
		const sub = lessonFromUntis(
			p({ id: 3, startTime: 1145, endTime: 1230, te: [{ id: 5, name: 'Sch', orgid: 1 }] }),
			GRID
		);
		expect(sub.note).toBe('Vertretung');
		const irregular = lessonFromUntis(
			p({ id: 4, startTime: 800, endTime: 845, code: 'irregular', su: [], lstext: 'Ausflug' }),
			GRID
		);
		expect(irregular).toMatchObject({ status: 'changed', subject: 'Ausflug', note: null });
	});

	it('sortiert, Ausfall vor Ersatz, kaputte Einträge weg', () => {
		const list = lessonsFromUntis(
			[
				p({ id: 3, startTime: 955, endTime: 1040, code: 'irregular', su: [{ id: 2, name: 'D' }] }),
				p({ id: 2, startTime: 955, endTime: 1040, code: 'cancelled' }),
				p({ id: 1, startTime: 800, endTime: 845 }),
				p({ id: 9, startTime: 900, endTime: 900 })
			],
			GRID
		);
		expect(list.map((l) => `${l.start} ${l.status}`)).toEqual([
			'08:00 normal',
			'09:55 cancelled',
			'09:55 changed'
		]);
	});
});

describe('Schultag zusammenfassen', () => {
	const lessons = lessonsFromUntis(
		[
			p({ id: 1, startTime: 800, endTime: 845, code: 'cancelled' }),
			p({
				id: 2,
				startTime: 850,
				endTime: 935,
				code: 'cancelled',
				su: [{ id: 3, name: 'E', longname: 'Englisch' }]
			}),
			p({ id: 3, startTime: 955, endTime: 1040, su: [{ id: 4, name: 'D', longname: 'Deutsch' }] }),
			p({ id: 4, startTime: 1045, endTime: 1130, ro: [{ id: 2, name: 'B12', orgname: 'A3' }] }),
			p({
				id: 5,
				startTime: 1145,
				endTime: 1230,
				code: 'cancelled',
				su: [{ id: 5, name: 'Sp', longname: 'Sport' }]
			})
		],
		GRID
	);

	it('später anfangen, früher aus, Änderungen', () => {
		const d = schoolDay(lessons, '2026-12-23')!;
		expect(d).toMatchObject({
			start: '09:55',
			end: '11:30',
			regularStart: '08:00',
			regularEnd: '12:30',
			startPeriod: 3
		});
		expect(d.changes).toEqual([
			'Mathematik (1. Std.) fällt aus',
			'Englisch (2. Std.) fällt aus',
			'Mathematik (4. Std.): Raum B12 statt A3',
			'Sport (5. Std.) fällt aus'
		]);
		expect(isUnusual(d)).toBe(true);
		expect(schoolDayText(d)).toBe(
			'Erst zur 3. Stunde (09:55). Schule aus um 11:30 statt 12:30. Mathematik (1. Std.) fällt aus · Englisch (2. Std.) fällt aus · Mathematik (4. Std.): Raum B12 statt A3 · Sport (5. Std.) fällt aus'
		);
	});

	it('ohne Stunden null, alles normal ist nicht ungewöhnlich, alles fällt aus', () => {
		expect(schoolDay(lessons, '2026-12-24')).toBeNull();
		const normal = schoolDay(
			lessonsFromUntis([p({ id: 1, startTime: 800, endTime: 845 })], GRID),
			'2026-12-23'
		)!;
		expect(isUnusual(normal)).toBe(false);
		expect(schoolDayText(normal)).toBe('');
		const off = schoolDay(
			lessonsFromUntis([p({ id: 1, startTime: 800, endTime: 845, code: 'cancelled' })], GRID),
			'2026-12-23'
		)!;
		expect(off.start).toBeNull();
		expect(isUnusual(off)).toBe(true);
		expect(schoolDayText(off)).toBe('Alle Stunden fallen aus.');
	});

	it('Ersatz zur selben Zeit zählt statt des Ausfalls', () => {
		const d = schoolDay(
			lessonsFromUntis(
				[
					p({ id: 1, startTime: 800, endTime: 845, code: 'cancelled' }),
					p({
						id: 2,
						startTime: 800,
						endTime: 845,
						code: 'irregular',
						substText: 'Vertretung Physik',
						su: [{ id: 9, name: 'Ph', longname: 'Physik' }]
					})
				],
				GRID
			),
			'2026-12-23'
		)!;
		expect(d.start).toBe('08:00');
		expect(d.changes).toEqual(['Physik (1. Std.): Vertretung Physik']);
	});

	it('lange Fachnamen werden abgekürzt, ohne Raster die Uhrzeit', () => {
		expect(
			changeText({
				...lessons[0],
				subjectLong: 'Naturwissenschaften und Technik',
				subject: 'NWT',
				period: null
			})
		).toBe('NWT um 08:00 fällt aus');
	});
});

describe('Adressen', () => {
	it('WebUntis-Adresse aus dem Browser', () => {
		expect(
			parseUntisUrl('https://neilo.webuntis.com/WebUntis/?school=gym-musterstadt#/basic/login')
		).toEqual({
			server: 'neilo.webuntis.com',
			school: 'gym-musterstadt'
		});
		expect(
			parseUntisUrl('https://Ajax.WebUntis.com/WebUntis/#/basic/login?school=Real+Schule')
		).toEqual({
			server: 'ajax.webuntis.com',
			school: 'Real Schule'
		});
		expect(parseUntisUrl('https://evil.example.com/?school=x')).toBeNull();
		expect(parseUntisUrl('https://neilo.webuntis.com/WebUntis/')).toBeNull();
		expect(parseUntisUrl('kein link')).toBeNull();
	});

	it('nur WebUntis-Server', () => {
		expect(isUntisServer('neilo.webuntis.com')).toBe(true);
		expect(isUntisServer('webuntis.com')).toBe(false);
		expect(isUntisServer('a.b.webuntis.com')).toBe(false);
		expect(isUntisServer('neilo.webuntis.com.evil.de')).toBe(false);
	});

	it('Wochenbeginn', () => {
		expect(schoolWeekStart('2026-12-23')).toBe('2026-12-21');
		expect(schoolWeekStart('2026-12-21')).toBe('2026-12-21');
		expect(schoolWeekStart('2026-12-26')).toBe('2026-12-28');
		expect(schoolWeekStart('2026-12-27')).toBe('2026-12-28');
	});
});

describe('Stundenplan von Hand, Wächter, neues Schuljahr (P15)', () => {
	const entries = [
		{
			id: 'a',
			memberId: 'm',
			weekday: 1,
			start: '08:00',
			end: '08:45',
			subject: 'Mathe',
			kind: 'lesson' as const
		},
		{
			id: 'b',
			memberId: 'm',
			weekday: 1,
			start: '12:00',
			end: '16:00',
			subject: 'Hort',
			kind: 'care' as const
		},
		{
			id: 'c',
			memberId: 'm',
			weekday: 2,
			start: '08:00',
			end: '08:45',
			subject: 'Deutsch',
			kind: 'lesson' as const
		}
	];

	it('macht aus dem Wochenplan Stunden – nicht an freien Tagen, ohne Hort', () => {
		// 2027-03-01 ist ein Montag, 2027-03-02 Dienstag (frei)
		const list = manualLessons(
			entries,
			['2027-03-01', '2027-03-02', '2027-03-08'],
			(d) => d === '2027-03-02'
		);
		expect(list.map((l) => `${l.day} ${l.subject}`)).toEqual([
			'2027-03-01 Mathe',
			'2027-03-08 Mathe'
		]);
		expect(careOn(entries, 'm', 1).map((e) => e.end)).toEqual(['16:00']);
	});

	it('meldet einen leeren Plan erst ab drei Schultagen', () => {
		const days = ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04'];
		expect(planLooksEmpty([], days, () => false)).toBe(true);
		expect(planLooksEmpty([], days, (d) => d !== '2027-03-01')).toBe(false);
		expect(planLooksEmpty([{ day: '2027-03-03' }], days, () => false)).toBe(false);
	});

	it('findet den ersten Schultag nach den Sommerferien vier Wochen vorher', () => {
		const holidays = [{ name: 'Sommerferien', start: '2027-07-01', end: '2027-08-13' }];
		expect(schoolYearStart('2027-07-10', holidays)).toBeNull();
		expect(schoolYearStart('2027-07-20', holidays)).toBe('2027-08-16');
		expect(schoolYearStart('2027-08-20', holidays)).toBeNull();
	});
});
