import { describe, expect, it } from 'vitest';
import { matchCommand } from './commands';
import { tokenize } from './text';

describe('Sprache: Aufgaben-Vorlagen', () => {
	const opts = {
		today: '2027-01-02',
		members: [
			{ id: 'm', name: 'Mama', alias: null },
			{ id: 'b', name: 'Ben', alias: null }
		]
	};
	const m = (t: string) => matchCommand(tokenize(t), opts);

	it('Aufgabe aus Vorlage, Listeneintrag, Vorlagen vorlesen', () => {
		expect(m('Neue Aufgabe für Ben: Bad und Flur aufräumen')).toMatchObject({
			id: 'chore.add',
			params: { member: 'b' },
			missing: []
		});
		expect(String(m('Neue Aufgabe für Ben: Bad und Flur aufräumen')?.params.text)).toMatch(
			/Bad.*Flur aufräumen/
		);
		expect(m('Neuer Raum: Dachboden')).toMatchObject({
			id: 'chore.option.add',
			params: { text: 'Dachboden' }
		});
		expect(m('Welche Aufgaben-Vorlagen gibt es?')?.id).toBe('chore.templates');
	});
});
