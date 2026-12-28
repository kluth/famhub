import { describe, expect, it } from 'vitest';
import { MAX_EVENTS, MAX_OCCURRENCES, parseIcs } from './ical';
import {
	isTreePickup,
	shiftForHolidays,
	classifyWaste,
	mergePickups,
	pickupDayLabel,
	pickupHint,
	ruleDates,
	upcomingPickupDays,
	wasteNotice,
	type Pickup
} from './waste';

describe('classifyWaste', () => {
	it('ordnet typische Bezeichnungen zu', () => {
		expect(classifyWaste('Restabfall 80l')).toBe('rest');
		expect(classifyWaste('Restmüll')).toBe('rest');
		expect(classifyWaste('Bioabfall')).toBe('bio');
		expect(classifyWaste('Biotonne')).toBe('bio');
		expect(classifyWaste('Gelbe Tonne')).toBe('plastic');
		expect(classifyWaste('Gelber Sack')).toBe('plastic');
		expect(classifyWaste('Leichtverpackungen (LVP)')).toBe('plastic');
		expect(classifyWaste('Altpapier')).toBe('paper');
		expect(classifyWaste('Blaue Tonne')).toBe('paper');
		expect(classifyWaste('Altglas')).toBe('glass');
		expect(classifyWaste('Sperrmüll auf Abruf')).toBe('bulky');
		expect(classifyWaste('Weihnachtsbaum-Abholung')).toBe('other');
	});
});

describe('ruleDates', () => {
	it('liefert die Termine eines Rhythmus im Zeitraum', () => {
		const rule = { startDate: '2026-12-01', intervalWeeks: 2 };
		expect(ruleDates(rule, '2026-12-10', '2027-01-05')).toEqual(['2026-12-15', '2026-12-29']);
		expect(ruleDates(rule, '2026-11-01', '2026-12-01')).toEqual(['2026-12-01']);
		expect(ruleDates(rule, '2026-11-01', '2026-11-30')).toEqual([]);
	});
});

describe('mergePickups, pickupHint, wasteNotice', () => {
	const list = mergePickups([
		{ date: '2026-12-22', type: 'paper', label: 'Altpapier' },
		{ date: '2026-12-21', type: 'plastic', label: 'Gelbe Tonne' },
		{ date: '2026-12-21', type: 'plastic', label: 'Gelber Sack' },
		{ date: '2026-12-21', type: 'rest', label: 'Restmüll' }
	]);

	it('fasst doppelte Abholungen zusammen und sortiert', () => {
		expect(list.map((p) => `${p.date} ${p.type}`)).toEqual([
			'2026-12-21 rest',
			'2026-12-21 plastic',
			'2026-12-22 paper'
		]);
	});

	it('zeigt morgen vor heute', () => {
		expect(pickupHint(list, '2026-12-20')?.when).toBe('Morgen');
		expect(pickupHint(list, '2026-12-21')?.pickups.map((p) => p.type)).toEqual(['paper']);
		expect(pickupHint(list, '2026-12-22')?.when).toBe('Heute');
		expect(pickupHint(list, '2026-12-23')).toBeNull();
	});

	it('formuliert den Hinweis am Vorabend', () => {
		expect(wasteNotice(list.slice(0, 2)).title).toBe('⚫🟡 Morgen: Restmüll, Gelber Sack');
	});
});

describe('parseIcs', () => {
	const ics = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'BEGIN:VEVENT',
		'UID:a',
		'DTSTART;VALUE=DATE:20261221',
		'SUMMARY:Gelbe Tonne',
		'END:VEVENT',
		'BEGIN:VEVENT',
		'UID:b',
		'DTSTART;VALUE=DATE:20261201',
		'RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20270131',
		'EXDATE;VALUE=DATE:20261229',
		'SUMMARY:Restabfall',
		'END:VEVENT',
		'BEGIN:VEVENT',
		'UID:b',
		'RECURRENCE-ID;VALUE=DATE:20261229',
		'DTSTART;VALUE=DATE:20261230',
		'SUMMARY:Restabfall',
		'END:VEVENT',
		'BEGIN:VEVENT',
		'UID:c',
		'DTSTART:20261222T050000Z',
		'SUMMARY:Alt\\, papier',
		' (blaue Tonne)',
		'END:VEVENT',
		'BEGIN:VEVENT',
		'UID:d',
		'DTSTART;VALUE=DATE:20261223',
		'STATUS:CANCELLED',
		'SUMMARY:Bio',
		'END:VEVENT',
		'END:VCALENDAR'
	].join('\r\n');

	it('liest Einzeltermine, Serien, Ausnahmen und Verschiebungen', () => {
		const result = parseIcs(ics, {
			from: '2026-12-20',
			to: '2027-01-20',
			timeZone: 'Europe/Berlin'
		});
		expect(result).toEqual([
			{ date: '2026-12-21', summary: 'Gelbe Tonne' },
			{ date: '2026-12-22', summary: 'Alt, papier(blaue Tonne)' },
			{ date: '2026-12-30', summary: 'Restabfall' },
			{ date: '2027-01-12', summary: 'Restabfall' }
		]);
	});

	it('zählt COUNT ab dem Serienbeginn', () => {
		const text = [
			'BEGIN:VEVENT',
			'DTSTART;VALUE=DATE:20261201',
			'RRULE:FREQ=WEEKLY;COUNT=3',
			'SUMMARY:Papier',
			'END:VEVENT'
		].join('\n');
		expect(
			parseIcs(text, { from: '2026-12-10', to: '2027-12-31', timeZone: 'Europe/Berlin' }).map(
				(o) => o.date
			)
		).toEqual(['2026-12-15']);
	});
});

describe('parseIcs gegen präparierte Kalender', () => {
	const event = (start: string, rule: string, uid = 'x') =>
		`BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART;VALUE=DATE:${start}\r\nRRULE:${rule}\r\nSUMMARY:Restmüll\r\nEND:VEVENT\r\n`;
	const window = { from: '2026-12-01', to: '2026-12-31', timeZone: 'Europe/Berlin' };

	it('springt bei alten Serien direkt in den Zeitraum – mit den richtigen Tagen', () => {
		const daily = parseIcs(
			`BEGIN:VCALENDAR\r\n${event('19000101', 'FREQ=DAILY')}END:VCALENDAR`,
			window
		);
		expect(daily).toHaveLength(31);
		expect(daily[0].date).toBe('2026-12-01');
		expect(daily.at(-1)!.date).toBe('2026-12-31');

		// 01.01.1900 war ein Montag: alle zwei Wochen montags
		const biweekly = parseIcs(
			`BEGIN:VCALENDAR\r\n${event('19000101', 'FREQ=WEEKLY;INTERVAL=2')}END:VCALENDAR`,
			window
		);
		expect(biweekly.map((o) => o.date)).toEqual(['2026-12-14', '2026-12-28']);

		// COUNT zählt ab dem Start, auch wenn vorgesprungen wird
		const counted = parseIcs(
			`BEGIN:VCALENDAR\r\n${event('20261125', 'FREQ=DAILY;COUNT=10')}END:VCALENDAR`,
			window
		);
		expect(counted.map((o) => o.date)).toEqual([
			'2026-12-01',
			'2026-12-02',
			'2026-12-03',
			'2026-12-04'
		]);
	});

	it('2 MB voller Endlos-Serien blockieren den Server nicht', () => {
		let body = 'BEGIN:VCALENDAR\r\n';
		for (let i = 0; body.length < 2 * 1024 * 1024; i++)
			body += event('19000101', 'FREQ=DAILY', `e${i}`);
		body += 'END:VCALENDAR\r\n';
		const started = performance.now();
		const result = parseIcs(body, { ...window, to: '2027-12-31' });
		expect(performance.now() - started).toBeLessThan(2000);
		expect(result.length).toBeLessThanOrEqual(MAX_OCCURRENCES + 400);
	});

	it('liest höchstens MAX_EVENTS Termine', () => {
		let body = 'BEGIN:VCALENDAR\r\n';
		for (let i = 0; i < MAX_EVENTS + 50; i++) {
			body += `BEGIN:VEVENT\r\nUID:${i}\r\nDTSTART;VALUE=DATE:20261215\r\nSUMMARY:Bio ${i}\r\nEND:VEVENT\r\n`;
		}
		expect(parseIcs(`${body}END:VCALENDAR`, window)).toHaveLength(MAX_EVENTS);
	});
});

describe('upcomingPickupDays', () => {
	const list: Pickup[] = [
		{ date: '2026-12-28', type: 'paper', label: '' },
		{ date: '2026-12-20', type: 'rest', label: '' },
		{ date: '2026-12-22', type: 'bio', label: '' },
		{ date: '2026-12-22', type: 'plastic', label: '' },
		{ date: '2026-12-24', type: 'glass', label: '' },
		{ date: '2027-01-05', type: 'rest', label: '' }
	];

	it('gruppiert ab heute nach Tag und begrenzt die Anzahl der Tage', () => {
		const days = upcomingPickupDays(list, '2026-12-21', 3);
		expect(days.map((d) => d.date)).toEqual(['2026-12-22', '2026-12-24', '2026-12-28']);
		expect(days[0].pickups.map((p) => p.type)).toEqual(['bio', 'plastic']);
	});

	it('zählt heute mit und liefert nichts ohne Termine', () => {
		expect(upcomingPickupDays(list, '2026-12-20', 1)).toEqual([
			{ date: '2026-12-20', pickups: [list[1]] }
		]);
		expect(upcomingPickupDays([], '2026-12-20')).toEqual([]);
	});
});

describe('pickupDayLabel', () => {
	it('nennt nahe Tage beim Namen, spätere mit Wochentag und Datum', () => {
		expect(pickupDayLabel('2026-12-21', '2026-12-21')).toBe('Heute');
		expect(pickupDayLabel('2026-12-22', '2026-12-21')).toBe('Morgen');
		expect(pickupDayLabel('2026-12-23', '2026-12-21')).toBe('Übermorgen');
		expect(pickupDayLabel('2026-12-25', '2026-12-21')).toBe('Fr 25.12.');
		expect(pickupDayLabel('2027-01-04', '2026-12-31')).toBe('Mo 4.1.');
	});
});

describe('Müll nach Feiertagen (P8)', () => {
	// Ostermontag 5.4.2027, Karfreitag 2.4.2027
	const holidays = new Set(['2027-03-26', '2027-04-02', '2027-04-05']);
	const isHoliday = (d: string) => holidays.has(d);
	it('verschiebt ab dem Feiertag der Woche um einen Tag', () => {
		expect(shiftForHolidays('2027-04-07', isHoliday)).toBe('2027-04-08');
		expect(shiftForHolidays('2027-04-05', isHoliday)).toBe('2027-04-06');
		// Feiertag nach dem Abholtag zählt nicht
		expect(shiftForHolidays('2027-03-31', isHoliday)).toBe('2027-03-31');
		// Karfreitag: auf Samstag
		expect(shiftForHolidays('2027-04-02', isHoliday)).toBe('2027-04-03');
		// Wochenende bleibt
		expect(shiftForHolidays('2027-04-10', isHoliday)).toBe('2027-04-10');
	});
	it('einmalige Regel und Weihnachtsbaum', () => {
		const once = { startDate: '2027-01-09', intervalWeeks: 0 };
		expect(ruleDates(once, '2027-01-01', '2027-01-31')).toEqual(['2027-01-09']);
		expect(ruleDates(once, '2027-01-10', '2027-01-31')).toEqual([]);
		expect(isTreePickup({ label: 'Weihnachtsbaumabfuhr' })).toBe(true);
		expect(isTreePickup({ label: 'Tannenbäume' })).toBe(true);
		expect(isTreePickup({ label: 'Restabfall 80l' })).toBe(false);
	});
});
