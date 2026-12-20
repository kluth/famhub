import { describe, expect, it } from 'vitest';
import { parseIcs } from './ical';
import { classifyWaste, mergePickups, pickupHint, ruleDates, wasteNotice } from './waste';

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
