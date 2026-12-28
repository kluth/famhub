import { describe, expect, it } from 'vitest';
import {
	between,
	bedtimeOn,
	dayKind,
	dstBedShift,
	dstLead,
	dstWakeShift,
	effectiveWakeTimes,
	nextSchoolIn,
	wakeOn,
	type DayKind,
	type TimeProfile
} from './time-profile';

// Ferien Mo 28.12.2026 bis Di 5.1.2027, Schule ab Mi 6.1.; 1.1. ist Feiertag (frei)
const holidays = new Set([
	'2026-12-26',
	'2026-12-27',
	'2026-12-28',
	'2026-12-29',
	'2026-12-30',
	'2026-12-31',
	'2027-01-01',
	'2027-01-02',
	'2027-01-03',
	'2027-01-04',
	'2027-01-05'
]);
const kindOf = (day: string): DayKind => dayKind(day, holidays.has(day), false);
const profile: TimeProfile = {
	wakeTimes: ['06:30', '06:30', '06:30', '06:30', '06:30', '08:00', '08:00'],
	holidayWake: '08:00',
	bedtime: '19:30',
	holidayBedtime: '20:30',
	easeDays: 3
};

describe('Zeitprofile (P8)', () => {
	it('kennt die Art des Tages', () => {
		expect(dayKind('2027-01-06', false, false)).toBe('school');
		expect(dayKind('2027-01-09', false, false)).toBe('weekend');
		expect(dayKind('2027-01-06', true, false)).toBe('free');
		expect(dayKind('2027-01-06', true, true)).toBe('sick');
	});

	it('zählt die Tage bis zur Schule', () => {
		expect(nextSchoolIn('2027-01-05', kindOf, 3)).toBe(1);
		expect(nextSchoolIn('2027-01-03', kindOf, 3)).toBe(3);
		expect(nextSchoolIn('2027-01-02', kindOf, 3)).toBe(Infinity);
	});

	it('rundet zwischen zwei Zeiten auf 5 Minuten', () => {
		expect(between('08:00', '06:30', 0.25)).toBe('07:40');
		expect(between('08:00', '06:30', 0.5)).toBe('07:15');
		expect(between('08:00', '06:30', 0.75)).toBe('06:55');
	});

	it('Ferien: eigene Aufstehzeit, am Ende gleitend zurück', () => {
		expect(wakeOn(profile, '2026-12-29', kindOf)).toBe('08:00');
		// Wochenende in den Ferien: Wochenendzeit
		expect(wakeOn(profile, '2027-01-02', kindOf)).toBe('08:00');
		// 3, 2, 1 Tage vor der Schule
		expect(wakeOn(profile, '2027-01-03', kindOf)).toBe('07:40');
		expect(wakeOn(profile, '2027-01-04', kindOf)).toBe('07:15');
		expect(wakeOn(profile, '2027-01-05', kindOf)).toBe('06:55');
		expect(wakeOn(profile, '2027-01-06', kindOf)).toBe('06:30');
		// Ohne Eingewöhnung bleibt es bei 8 Uhr
		expect(wakeOn({ ...profile, easeDays: 0 }, '2027-01-05', kindOf)).toBe('08:00');
	});

	it('ohne Ferienzeit gilt die Zeit des Wochentags', () => {
		const plain = { ...profile, holidayWake: null };
		expect(wakeOn(plain, '2026-12-29', kindOf)).toBe('06:30');
	});

	it('krank: keine Ampel; Ausnahme schlägt alles', () => {
		const sick = (day: string) => dayKind(day, false, day === '2027-01-07');
		expect(wakeOn(profile, '2027-01-07', sick)).toBe('');
		expect(
			wakeOn(profile, '2027-01-07', sick, [{ day: '2027-01-07', which: 'wake', time: '09:00' }])
		).toBe('09:00');
	});

	it('Schlafenszeit richtet sich nach dem nächsten Morgen', () => {
		// Vor dem ersten Ferientag schon später
		expect(bedtimeOn(profile, '2026-12-27', kindOf)).toBe('20:30');
		// Vor dem ersten Schultag wieder früh, davor gleitend
		expect(bedtimeOn(profile, '2027-01-05', kindOf)).toBe('19:30');
		expect(bedtimeOn(profile, '2027-01-04', kindOf)).toBe('19:45');
		expect(bedtimeOn(profile, '2027-01-03', kindOf)).toBe('20:00');
		expect(bedtimeOn(profile, '2027-01-02', kindOf)).toBe('20:15');
		expect(bedtimeOn(profile, '2026-12-30', kindOf)).toBe('20:30');
		expect(
			bedtimeOn(profile, '2027-01-05', kindOf, [{ day: '2027-01-05', which: 'bed', time: '21:00' }])
		).toBe('21:00');
		expect(bedtimeOn({ ...profile, bedtime: null }, '2027-01-05', kindOf)).toBeNull();
	});

	it('legt die nächsten 7 Tage auf die Wochentage', () => {
		// Ab Mo 4.1.: Mo 07:15, Di 06:55, Mi–Fr Schule, Sa/So 8:00, Mo (11.1.) nicht mehr drin
		expect(effectiveWakeTimes(profile, '2027-01-04', kindOf)).toEqual([
			'07:15',
			'06:55',
			'06:30',
			'06:30',
			'06:30',
			'08:00',
			'08:00'
		]);
	});
});

describe('Zeitumstellung gleitend (P15)', () => {
	const tz = 'Europe/Berlin';
	// 2027: Sommerzeit am 28.3., Winterzeit am 31.10.
	it('erkennt die Umstellung und rechnet die Schritte', () => {
		expect(dstLead('2027-03-24', tz)).toBeNull();
		expect(dstLead('2027-03-25', tz)).toBe(-15);
		expect(dstLead('2027-03-27', tz)).toBe(-45);
		expect(dstLead('2027-03-28', tz)).toBe(-60);
		expect(dstLead('2027-10-30', tz)).toBe(45);
		expect(dstWakeShift('2027-03-28', tz)).toBe(0);
		expect(dstBedShift('2027-03-27', tz)).toBe(-60);
	});

	it('verschiebt Ampel und Schlafenszeit nur mit Einstellung', () => {
		const p = {
			wakeTimes: ['06:30', '06:30', '06:30', '06:30', '06:30', '08:00', '08:00'],
			holidayWake: null,
			bedtime: '19:30',
			holidayBedtime: null,
			easeDays: 0
		};
		const kind = () => 'school' as const;
		// Freitag, 26.3.2027: zwei Tage vor der Umstellung
		expect(wakeOn(p, '2027-03-26', kind)).toBe('06:30');
		expect(wakeOn({ ...p, dstZone: tz }, '2027-03-26', kind)).toBe('06:00');
		expect(bedtimeOn({ ...p, dstZone: tz }, '2027-03-27', kind)).toBe('18:30');
		expect(wakeOn({ ...p, dstZone: tz }, '2027-03-28', kind)).toBe('08:00');
		// Ausnahmen bleiben, wie sie sind
		expect(
			wakeOn({ ...p, dstZone: tz }, '2027-03-26', kind, [
				{ day: '2027-03-26', which: 'wake', time: '07:00' }
			])
		).toBe('07:00');
	});
});
