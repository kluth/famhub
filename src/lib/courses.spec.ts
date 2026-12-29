import { describe, expect, it } from 'vitest';
import {
	courseItems,
	courseOn,
	coursesSpeech,
	courseText,
	endNotice,
	endsIn,
	splitDays,
	type CourseLike
} from './courses';

const swim: CourseLike = {
	id: 'c1',
	memberId: 'ben',
	title: 'Schwimmkurs',
	icon: '🏊',
	weekday: 1,
	start: '15:00',
	end: '16:00',
	place: 'Hallenbad',
	fromDay: '2027-01-04',
	untilDay: '2027-03-22',
	signupBy: null,
	bring: 'Badesachen, Handtuch; Duschgel'
};

describe('Kurse mit Block-Ende (P21c)', () => {
	it('weiß, wann der Kurs stattfindet', () => {
		expect(courseOn(swim, '2027-01-11')).toBe(true); // Montag
		expect(courseOn(swim, '2027-01-12')).toBe(false); // Dienstag
		expect(courseOn(swim, '2026-12-28')).toBe(false); // vor dem Beginn
		expect(courseOn(swim, '2027-03-22')).toBe(true); // letzter Tag
		expect(courseOn(swim, '2027-03-29')).toBe(false); // danach
		expect(courseOn({ ...swim, untilDay: null }, '2028-01-03')).toBe(true);
	});
	it('packt ein, was mit muss', () => {
		expect(courseItems(swim)).toEqual([
			{ key: 'course:c1:0', icon: '🏊', item: 'Badesachen', why: 'Schwimmkurs' },
			{ key: 'course:c1:1', icon: '🏊', item: 'Handtuch', why: 'Schwimmkurs' },
			{ key: 'course:c1:2', icon: '🏊', item: 'Duschgel', why: 'Schwimmkurs' }
		]);
		expect(courseItems({ ...swim, bring: null })).toEqual([]);
	});
	it('beschreibt den Kurs', () => {
		expect(courseText(swim)).toBe('Mo 15:00–16:00 · Hallenbad · bis 22.3.');
		expect(courseText({ ...swim, place: null, untilDay: null, weekday: 3 })).toBe('Mi 15:00–16:00');
	});
	it('meldet das Block-Ende zwei Wochen vorher', () => {
		expect(endsIn(swim, '2027-03-07')).toBeNull();
		expect(endsIn(swim, '2027-03-08')).toBe(14);
		expect(endsIn(swim, '2027-03-22')).toBe(0);
		expect(endsIn(swim, '2027-03-23')).toBeNull();
		expect(endsIn({ untilDay: null }, '2027-03-08')).toBeNull();
		expect(endNotice(swim, 'Ben', '2027-03-08').title).toBe('🏊 Schwimmkurs (Ben) endet am 22.3.');
		expect(endNotice(swim, 'Ben', '2027-03-21').title).toBe('🏊 Schwimmkurs (Ben) endet morgen');
		expect(endNotice(swim, 'Ben', '2027-03-22').title).toBe('🏊 Schwimmkurs (Ben) endet heute');
	});
	it('teilt den Kurs bei neuen Zeiten', () => {
		expect(splitDays(swim, '2027-02-01')).toEqual({
			oldUntil: '2027-01-31',
			newFrom: '2027-02-01',
			newUntil: '2027-03-22'
		});
		expect(splitDays(swim, '2027-01-04')).toBeNull();
		expect(splitDays(swim, '2027-04-01')).toBeNull();
	});
	it('liest die Kurse vor', () => {
		expect(coursesSpeech([{ child: 'Ben', course: swim }], '2027-01-04')).toBe(
			'Ben: Schwimmkurs Mo 15:00 bis 16:00, Hallenbad, bis 22.3.'
		);
		expect(coursesSpeech([{ child: 'Ben', course: swim }], '2027-04-01')).toBe(
			'Es sind keine Kurse eingetragen.'
		);
	});
});
