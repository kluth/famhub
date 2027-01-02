import { describe, expect, it } from 'vitest';
import { matchCommand } from './commands';
import { spokenWeekdays, weekdaysWords } from './weekdays';
import { tokenize } from './text';

const words = (t: string) => tokenize(t).map((x) => x.norm);

describe('Wiederkehrende Tage aus dem Satz', () => {
	it('erkennt jeden Montag, montags, Aufzählungen und Sammelbegriffe', () => {
		expect(spokenWeekdays(words('an den Turnbeutel jeden Montag'))).toEqual({
			days: [1],
			used: [3, 4]
		});
		expect(spokenWeekdays(words('jeden Montag und Donnerstag'))?.days).toEqual([1, 4]);
		expect(spokenWeekdays(words('jeden Montag und Donnerstag'))?.used).toEqual([0, 1, 2, 3]);
		expect(spokenWeekdays(words('montags und freitags'))).toEqual({
			days: [1, 5],
			used: [0, 1, 2]
		});
		expect(spokenWeekdays(words('immer mittwochs'))?.days).toEqual([3]);
		expect(spokenWeekdays(words('jeden Montagmorgen'))?.days).toEqual([1]);
		expect(spokenWeekdays(words('werktags'))?.days).toEqual([1, 2, 3, 4, 5]);
		expect(spokenWeekdays(words('jeden Werktag'))?.days).toEqual([1, 2, 3, 4, 5]);
		expect(spokenWeekdays(words('jeden Morgen'))?.days).toEqual([1, 2, 3, 4, 5, 6, 7]);
		expect(spokenWeekdays(words('täglich'))?.days).toEqual([1, 2, 3, 4, 5, 6, 7]);
		expect(spokenWeekdays(words('am Montag'))).toBeNull();
		expect(spokenWeekdays(words('morgen früh'))).toBeNull();
		expect(spokenWeekdays(words('jeden Montag'), new Set([1]))).toBeNull();
	});

	it('Worte für die Antwort', () => {
		expect(weekdaysWords([1])).toBe('jeden Montag');
		expect(weekdaysWords([1, 4])).toBe('jeden Montag und Donnerstag');
		expect(weekdaysWords([1, 3, 5])).toBe('jeden Montag, Mittwoch und Freitag');
		expect(weekdaysWords([1, 2, 3, 4, 5])).toBe('werktags');
		expect(weekdaysWords([1, 2, 3, 4, 5, 6, 7])).toBe('jeden Tag');
	});

	it('Sprachbefehle: Morgen-Erinnerung jeden Montag, dringende Aufgabe', () => {
		const opts = { today: '2027-01-02', members: [{ id: 'b', name: 'Ben', alias: null }] };
		const note = matchCommand(tokenize('Erinnere Ben jeden Montag früh an den Turnbeutel'), opts);
		expect(note?.id).toBe('morning.note.add');
		expect(note?.params).toMatchObject({ member: 'b', weekdays: '1' });
		expect(note?.params.day).toBeUndefined();
		const once = matchCommand(tokenize('Erinnere mich am Montag früh an den Zahnarzt'), opts);
		expect(once?.params.weekdays).toBeUndefined();
		expect(once?.params.day).toBe('2027-01-04');
		const chore = matchCommand(
			tokenize('Neue dringende Aufgabe für Ben: Anmeldung unterschreiben'),
			opts
		);
		expect(chore?.id).toBe('chore.add');
		expect(chore?.params).toMatchObject({ member: 'b', urgent: 1 });
		expect(chore?.params.text).toBe('Anmeldung unterschreiben');
		const plain = matchCommand(tokenize('Neue Aufgabe für Ben: Zimmer aufräumen'), opts);
		expect(plain?.params.urgent).toBeUndefined();
	});
});
