import { describe, expect, it } from 'vitest';
import {
	cleanNoteText,
	nextOn,
	noteOn,
	notesFor,
	notesSpoken,
	type NoteRow
} from './morning-notes';

const row = (over: Partial<NoteRow>): NoteRow => ({
	id: 'n1',
	memberId: null,
	text: 'Müll rausstellen',
	icon: '🗑️',
	day: null,
	weekdays: [],
	doneDay: null,
	...over
});

// 2027-01-04 ist ein Montag
describe('Morgen-Erinnerungen', () => {
	it('gilt einmalig an einem Tag oder an Wochentagen', () => {
		expect(noteOn(row({ day: '2027-01-04' }), '2027-01-04')).toBe(true);
		expect(noteOn(row({ day: '2027-01-04' }), '2027-01-05')).toBe(false);
		expect(noteOn(row({ weekdays: [1, 3] }), '2027-01-04')).toBe(true);
		expect(noteOn(row({ weekdays: [1, 3] }), '2027-01-05')).toBe(false);
		expect(noteOn(row({}), '2027-01-04')).toBe(false);
	});

	it('zeigt offene zuerst und „für alle“ vor einzelnen Personen', () => {
		const list = notesFor(
			[
				row({ id: 'a', memberId: 'mama', day: '2027-01-04' }),
				row({ id: 'b', weekdays: [1], doneDay: '2027-01-04' }),
				row({ id: 'c', weekdays: [1] }),
				row({ id: 'd', day: '2027-01-05' })
			],
			'2027-01-04'
		);
		expect(list.map((n) => n.id)).toEqual(['c', 'a', 'b']);
		expect(list[2]).toMatchObject({ done: true, repeats: true });
		expect(list[1].repeats).toBe(false);
	});

	it('hakt wiederkehrende nur für den Tag ab', () => {
		const [n] = notesFor([row({ weekdays: [1, 2], doneDay: '2027-01-04' })], '2027-01-05');
		expect(n.done).toBe(false);
	});

	it('findet den nächsten Tag', () => {
		expect(nextOn(row({ weekdays: [3] }), '2027-01-04')).toBe('2027-01-06');
		expect(nextOn(row({ day: '2027-01-03' }), '2027-01-04')).toBeNull();
		expect(nextOn(row({ day: '2027-01-09' }), '2027-01-04')).toBe('2027-01-09');
	});

	it('räumt gesprochene Sätze auf', () => {
		expect(cleanNoteText('mich daran, den Müll rauszustellen')).toBe('Den Müll rausstellen');
		expect(cleanNoteText('an Turnbeutel')).toBe('Turnbeutel');
		expect(cleanNoteText('uns früh Brot mitzunehmen')).toBe('Brot mitnehmen');
		expect(cleanNoteText('mich')).toBe('Mich');
	});

	it('liest offene Erinnerungen in der Ansage vor', () => {
		const names = new Map([['mama', 'Mama']]);
		const notes = notesFor(
			[
				row({ id: 'a', memberId: 'mama', text: 'Arzt anrufen', day: '2027-01-04' }),
				row({ id: 'b', text: 'Fenster zu', weekdays: [1] }),
				row({ id: 'c', text: 'Erledigt', weekdays: [1], doneDay: '2027-01-04' })
			],
			'2027-01-04'
		);
		expect(notesSpoken(notes, names)).toBe('Nicht vergessen: Fenster zu. Mama: Arzt anrufen.');
		expect(notesSpoken([], names)).toBeNull();
	});
});
