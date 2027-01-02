import { describe, expect, it } from 'vitest';
import { matchCommand } from './commands';
import { rhythmFields, rhythmWords, spokenRhythm } from './rhythm';
import { tokenize } from './text';

const words = (t: string) => tokenize(t).map((x) => x.norm);

describe('Rhythmus aus dem Satz', () => {
	it('erkennt Wochen, Tage und Kurzformen', () => {
		expect(spokenRhythm(words('Stall ausmisten alle 2 Wochen'))).toEqual({
			value: 'weeks:2',
			used: [2, 3, 4]
		});
		expect(spokenRhythm(words('alle zwei Wochen'))?.value).toBe('weeks:2');
		expect(spokenRhythm(words('alle 1 Woche'))?.value).toBe('weekly');
		expect(spokenRhythm(words('alle 80 Wochen'))?.value).toBe('weeks:52');
		expect(spokenRhythm(words('alle 14 Tage'))?.value).toBe('interval:14');
		expect(spokenRhythm(words('alle 1 Tag'))?.value).toBe('daily');
		expect(spokenRhythm(words('jede Woche'))?.value).toBe('weekly');
		expect(spokenRhythm(words('jeden Tag'))?.value).toBe('daily');
		expect(spokenRhythm(words('jeden Monat'))?.value).toBe('monthly');
		expect(spokenRhythm(words('einmal pro Woche'))).toEqual({ value: 'weekly', used: [0, 1, 2] });
		expect(spokenRhythm(words('einmal in der Woche'))).toEqual({
			value: 'weekly',
			used: [0, 1, 2, 3]
		});
		expect(spokenRhythm(words('einmal im Monat'))?.value).toBe('monthly');
		expect(spokenRhythm(words('einmal pro Tag'))).toBeNull();
		expect(spokenRhythm(words('täglich'))?.value).toBe('daily');
		expect(spokenRhythm(words('wöchentlich'))?.value).toBe('weekly');
		expect(spokenRhythm(words('vierzehntägig'))?.value).toBe('weeks:2');
		expect(spokenRhythm(words('Bad putzen'))).toBeNull();
		expect(spokenRhythm(words('alle Kinder'))).toBeNull();
		expect(spokenRhythm(words('alle 2 Wochen'), new Set([1]))).toBeNull();
	});

	it('liefert Formularfelder und Worte für die Antwort', () => {
		expect(rhythmFields('weeks:3')).toEqual({ recurrence: 'weeks', everyWeeks: '3' });
		expect(rhythmFields('interval:10')).toEqual({ recurrence: 'interval', everyDays: '10' });
		expect(rhythmFields('monthly')).toEqual({ recurrence: 'monthly' });
		expect(rhythmWords('weeks:2')).toBe('alle 2 Wochen, irgendwann in der Woche');
		expect(rhythmWords('interval:10')).toBe('alle 10 Tage');
		expect(rhythmWords('weekly')).toBe('einmal pro Woche, irgendwann in der Woche');
		expect(rhythmWords('monthly')).toBe('einmal im Monat');
		expect(rhythmWords('daily')).toBe('jeden Tag');
	});

	it('die Zahl im Rhythmus sind keine Punkte', () => {
		const opts = { today: '2027-01-02', members: [{ id: 'b', name: 'Ben', alias: null }] };
		const m = matchCommand(
			tokenize('Neue Aufgabe für Ben: Kaninchenstall ausmisten alle 2 Wochen, 5 Punkte'),
			opts
		);
		expect(m?.params).toMatchObject({ member: 'b', rhythm: 'weeks:2', number: 5 });
		expect(m?.params.text).toBe('Kaninchenstall ausmisten');
	});
});
