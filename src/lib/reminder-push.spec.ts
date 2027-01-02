import { describe, expect, it } from 'vitest';
import {
	clockIn,
	notePush,
	parsePushTime,
	pushAudience,
	pushDue,
	urgentPush
} from './reminder-push';

describe('Erinnerungen aufs Handy', () => {
	it('Uhrzeit in der Zeitzone und fällig ab der eingestellten Zeit', () => {
		expect(clockIn(new Date('2027-01-04T05:30:00Z'), 'Europe/Berlin')).toBe('06:30');
		expect(clockIn(new Date('2027-07-05T04:05:00Z'), 'Europe/Berlin')).toBe('06:05');
		expect(pushDue('06:29', '06:30')).toBe(false);
		expect(pushDue('06:30', '06:30')).toBe(true);
		expect(pushDue('16:00', '06:30')).toBe(true);
		expect(pushDue('16:00', null)).toBe(false);
		expect(pushDue('16:00', 'kaputt')).toBe(false);
	});

	it('liest die Uhrzeit aus dem Formular', () => {
		expect(parsePushTime('')).toBeNull();
		expect(parsePushTime('  ')).toBeNull();
		expect(parsePushTime('6:30')).toBe('06:30');
		expect(parsePushTime('16:05')).toBe('16:05');
		expect(parsePushTime('24:00')).toBeUndefined();
		expect(parsePushTime('12:60')).toBeUndefined();
		expect(parsePushTime('halb sieben')).toBeUndefined();
	});

	it('Kinder bekommen es mit den Eltern, Erwachsene allein, ohne Person alle', () => {
		const people = [
			{ id: 'mama', role: 'parent' },
			{ id: 'papa', role: 'parent' },
			{ id: 'ben', role: 'child' }
		];
		expect(pushAudience(['ben'], people)).toEqual(['ben', 'mama', 'papa']);
		expect(pushAudience(['mama'], people)).toEqual(['mama']);
		expect(pushAudience(['mama', 'ben'], people)).toEqual(['mama', 'ben', 'papa']);
		expect(pushAudience([], people)).toEqual([]);
	});

	it('Texte der Mitteilungen', () => {
		const names = new Map([['ben', 'Ben']]);
		expect(notePush({ icon: '🎒', text: 'Turnbeutel', memberId: 'ben' }, names)).toEqual({
			title: '📌 Nicht vergessen',
			body: '🎒 Turnbeutel (Ben)'
		});
		expect(notePush({ icon: '📌', text: 'Fenster zu', memberId: null }, names).body).toBe(
			'📌 Fenster zu'
		);
		expect(urgentPush({ icon: '✍️', title: 'Anmeldung' }, ['Ben'], false)).toEqual({
			title: '❗ Heute dringend',
			body: '✍️ Anmeldung – Ben'
		});
		expect(urgentPush({ icon: '✍️', title: 'Anmeldung' }, [], true)).toEqual({
			title: '❗ Noch offen und dringend',
			body: '✍️ Anmeldung'
		});
	});
});
