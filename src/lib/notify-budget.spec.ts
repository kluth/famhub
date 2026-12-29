import { describe, expect, it } from 'vitest';
import { decide, digest, inQuietHours, isHhmm, type BudgetPrefs } from './notify-budget.js';

const NONE: BudgetPrefs = { quietFrom: null, quietTo: null, loudPerHour: 0, quietHolidays: false };

describe('Ruhezeit', () => {
	it('am Tag', () => {
		expect(inQuietHours('12:59', '13:00', '15:00')).toBe(false);
		expect(inQuietHours('13:00', '13:00', '15:00')).toBe(true);
		expect(inQuietHours('14:59', '13:00', '15:00')).toBe(true);
		expect(inQuietHours('15:00', '13:00', '15:00')).toBe(false);
	});
	it('über Mitternacht', () => {
		expect(inQuietHours('21:59', '22:00', '06:30')).toBe(false);
		expect(inQuietHours('22:00', '22:00', '06:30')).toBe(true);
		expect(inQuietHours('03:00', '22:00', '06:30')).toBe(true);
		expect(inQuietHours('06:29', '22:00', '06:30')).toBe(true);
		expect(inQuietHours('06:30', '22:00', '06:30')).toBe(false);
	});
	it('ohne oder ungültig: keine Ruhezeit', () => {
		expect(inQuietHours('03:00', null, '06:00')).toBe(false);
		expect(inQuietHours('03:00', '22:00', '22:00')).toBe(false);
		expect(inQuietHours('03:00', '25:00', '06:00')).toBe(false);
		expect(isHhmm('07:05')).toBe(true);
		expect(isHhmm('7:05')).toBe(false);
		expect(isHhmm(null)).toBe(false);
	});
});

describe('Meldungs-Budget', () => {
	const base = { time: '12:00', kind: 'chores', holiday: false, loudLastHour: 0 };
	it('ohne Einstellung: senden', () => {
		expect(decide({ ...base, prefs: NONE })).toBe('send');
		expect(decide({ ...base, prefs: NONE, silent: true })).toBe('silent');
	});
	it('Ruhezeit sammelt – auch leise Meldungen', () => {
		const prefs = { ...NONE, quietFrom: '11:00', quietTo: '13:00' };
		expect(decide({ ...base, prefs })).toBe('hold');
		expect(decide({ ...base, prefs, silent: true })).toBe('hold');
	});
	it('über dem Budget ohne Ton', () => {
		const prefs = { ...NONE, loudPerHour: 3 };
		expect(decide({ ...base, prefs, loudLastHour: 2 })).toBe('send');
		expect(decide({ ...base, prefs, loudLastHour: 3 })).toBe('silent');
	});
	it('Feiertag: Aufgaben und Müll leise, Termine laut', () => {
		const prefs = { ...NONE, quietHolidays: true };
		expect(decide({ ...base, prefs, holiday: true })).toBe('silent');
		expect(decide({ ...base, prefs, holiday: true, kind: 'waste' })).toBe('silent');
		expect(decide({ ...base, prefs, holiday: true, kind: 'calendar' })).toBe('send');
		expect(decide({ ...base, prefs, holiday: false })).toBe('send');
		expect(decide({ ...base, prefs: NONE, holiday: true })).toBe('send');
	});
});

describe('Zusammenfassung', () => {
	it('eine, mehrere, viele', () => {
		expect(digest(['A'])).toEqual({ title: '🌅 1 Meldung aus der Ruhezeit', body: 'A' });
		expect(digest(['A', 'B'])).toEqual({ title: '🌅 2 Meldungen aus der Ruhezeit', body: 'A · B' });
		expect(digest(['A', 'B', 'C', 'D', 'E', 'F']).body).toBe('A · B · C · D · und 2 weitere');
	});
});
