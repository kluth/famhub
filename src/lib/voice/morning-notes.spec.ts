import { describe, expect, it } from 'vitest';
import { matchCommand } from './commands';
import { tokenize } from './text';

describe('Sprache: Morgen-Erinnerungen', () => {
	it('Morgen-Erinnerungen per Sprache', () => {
		const opts = {
			today: '2027-01-02',
			members: [
				{ id: 'm', name: 'Mama', alias: null },
				{ id: 'p', name: 'Papa', alias: null }
			]
		};
		const m = (t: string) => matchCommand(tokenize(t), opts);
		expect(m('Erinnere mich morgen früh an den Zahnarzttermin')).toMatchObject({
			id: 'morning.note.add',
			params: { day: '2027-01-03' },
			missing: []
		});
		expect(String(m('Erinnere mich morgen früh an den Zahnarzttermin')?.params.text)).toMatch(
			/Zahnarzttermin/
		);
		expect(m('Erinnere Papa morgen früh daran, den Müll rauszubringen')).toMatchObject({
			id: 'morning.note.add',
			params: { member: 'p', day: '2027-01-03' }
		});
		expect(m('Morgenerinnerung: Fenster schließen')?.id).toBe('morning.note.add');
		expect(m('Was soll ich heute nicht vergessen?')?.id).toBe('morning.note.list');
		expect(m('Erinnerung Arzt anrufen erledigt')).toMatchObject({
			id: 'morning.note.done',
			params: { text: 'Arzt anrufen' }
		});
	});
});
