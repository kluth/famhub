import { expect, it } from 'vitest';
import { QUICK_ADD, quickAddFor } from './quick-add';

const all = () => true;

it('Eltern sehen alles, was zur Seite gehört, steht unten am Knopf', () => {
	expect(quickAddFor('parent', '/app', all).map((q) => q.key)).toEqual(QUICK_ADD.map((q) => q.key));
	expect(quickAddFor('parent', '/app/chores', all).map((q) => q.key)).toEqual([
		'event',
		'shopping',
		'note',
		'reminder',
		'pack',
		'acquisition',
		'chore'
	]);
	expect(
		quickAddFor('parent', '/app/morning', all)
			.slice(-2)
			.map((q) => q.key)
	).toEqual(['reminder', 'pack']);
	expect(quickAddFor('parent', '/app/calendar/karte', all).at(-1)?.key).toBe('event');
});

it('Kinder und Gäste: nur, was sie anlegen und öffnen dürfen', () => {
	const onlyBoard = (_role: string, path: string) => path === '/app/board';
	expect(quickAddFor('child', '/app', all).map((q) => q.key)).toEqual([
		'event',
		'shopping',
		'note'
	]);
	expect(quickAddFor('guest', '/app', onlyBoard).map((q) => q.key)).toEqual(['note']);
});
