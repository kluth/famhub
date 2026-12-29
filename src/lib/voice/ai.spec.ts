import { describe, expect, it } from 'vitest';
import { AI_SCHEMA, aiPrompt, isAiModel, toUnderstanding, VOICE_AI_MODELS } from './ai';
import { parseUtterance, type VoiceContext } from './intents';

const ctx: VoiceContext = {
	today: '2026-12-21',
	members: [
		{ id: 'emma', name: 'Emma' },
		{ id: 'paul', name: 'Paul' }
	],
	chores: [
		{ id: 'teeth', title: 'Zähne putzen' },
		{ id: 'room', title: 'Zimmer aufräumen' }
	],
	lists: [
		{ id: 'super', name: 'Supermarkt' },
		{ id: 'drog', name: 'Drogerie' }
	],
	specials: [{ key: 'countdown:zoo', title: 'Zoobesuch' }],
	turns: [{ id: 'front', title: 'Vorne sitzen' }]
};

const empty = {
	speaker: null,
	member: null,
	day: null,
	page: null,
	meal_slot: null,
	waste_type: null,
	countdown: null,
	countdown_ref: null,
	chore_ids: [],
	items: [],
	list_id: null,
	turn_id: null
};
const understand = (raw: Record<string, unknown>) => toUnderstanding({ ...empty, ...raw }, ctx);

describe('Modelle', () => {
	it('kennt nur die angebotenen Modelle', () => {
		expect(VOICE_AI_MODELS.map((m) => m.value)).toEqual([
			'claude-opus-5-6',
			'claude-sonnet-5-6',
			'claude-haiku-5-5'
		]);
		expect(isAiModel('claude-haiku-5-5')).toBe(true);
		expect(isAiModel('gpt-4')).toBe(false);
	});

	it('Schema verlangt jedes Feld und nichts darüber hinaus', () => {
		expect(AI_SCHEMA.additionalProperties).toBe(false);
		expect([...AI_SCHEMA.required].sort()).toEqual(Object.keys(AI_SCHEMA.properties).sort());
		expect(AI_SCHEMA.properties.intent.enum).not.toContain('greet');
	});
});

describe('Prompt', () => {
	it('enthält Daten, Verlauf und Satz', () => {
		const prompt = aiPrompt(
			ctx,
			'Und morgen?',
			[{ user: 'Wie wird das Wetter?', assistant: 'Sonnig.' }],
			{ weekday: 1, time: '17:40', roles: { emma: 'child', paul: 'parent' } }
		);
		expect(prompt).toContain('Montag, 2026-12-21, 17:40 Uhr');
		expect(prompt).toContain('"id":"emma","name":"Emma","rolle":"Kind"');
		expect(prompt).toContain('"rolle":"Elternteil"');
		expect(prompt).toContain('"id":"teeth","titel":"Zähne putzen"');
		expect(prompt).toContain('"key":"countdown:zoo"');
		expect(prompt).toContain('Weihnachten');
		expect(prompt).toContain('Person: Wie wird das Wetter?\nTablet: Sonnig.');
		expect(prompt).toContain('Erkannter Satz: "Und morgen?"');
	});

	it('ohne Verlauf', () => {
		const prompt = aiPrompt(ctx, 'Hallo', [], { weekday: 7, time: '08:00' });
		expect(prompt).toContain('Sonntag');
		expect(prompt).toContain('Bisheriges Gespräch: keins');
		expect(prompt).not.toContain('rolle');
	});
});

describe('Antwort von Claude prüfen', () => {
	it('verwirft Unbrauchbares', () => {
		expect(toUnderstanding(null, ctx)).toBeNull();
		expect(toUnderstanding('weather', ctx)).toBeNull();
		expect(understand({ intent: 'greet' })).toBeNull();
		expect(understand({ intent: 'rm -rf' })).toBeNull();
	});

	it('Wetter, Termine, Essen mit Tag', () => {
		expect(understand({ intent: 'weather', day: 1 })?.intent).toEqual({ kind: 'weather', day: 1 });
		expect(understand({ intent: 'agenda', day: 13 })?.intent).toEqual({ kind: 'agenda', day: 13 });
		expect(understand({ intent: 'agenda', day: 14 })?.intent).toEqual({ kind: 'agenda', day: 0 });
		expect(understand({ intent: 'agenda', day: -1 })?.intent).toEqual({ kind: 'agenda', day: 0 });
		expect(understand({ intent: 'agenda', day: 1.5 })?.intent).toEqual({ kind: 'agenda', day: 0 });
		expect(understand({ intent: 'meal', day: 2, meal_slot: 'dinner' })?.intent).toEqual({
			kind: 'meal',
			day: 2,
			slot: 'dinner'
		});
		expect(understand({ intent: 'meal', meal_slot: 'lunch' })?.intent).toEqual({
			kind: 'meal',
			day: 0,
			slot: 'lunch'
		});
		expect(understand({ intent: 'meal', meal_slot: 'breakfast' })?.intent).toEqual({
			kind: 'meal',
			day: 0,
			slot: null
		});
	});

	it('Seiten nur aus der Liste', () => {
		expect(understand({ intent: 'navigate', page: '/kiosk/meals' })?.intent).toEqual({
			kind: 'navigate',
			page: '/kiosk/meals'
		});
		expect(understand({ intent: 'navigate', page: '/admin' })?.intent).toEqual({ kind: 'unknown' });
		expect(understand({ intent: 'navigate' })?.intent).toEqual({ kind: 'unknown' });
	});

	it('Müll', () => {
		expect(understand({ intent: 'waste', waste_type: 'paper' })?.intent).toEqual({
			kind: 'waste',
			type: 'paper'
		});
		expect(understand({ intent: 'waste', waste_type: 'atom' })?.intent).toEqual({
			kind: 'waste',
			type: null
		});
	});

	it('Countdowns', () => {
		expect(
			understand({ intent: 'countdown', countdown: 'birthday', member: 'paul' })?.intent
		).toEqual({
			kind: 'countdown',
			target: { kind: 'birthday', memberId: 'paul' }
		});
		expect(
			understand({ intent: 'countdown', countdown: 'birthday', member: 'fremd' })?.intent
		).toEqual({ kind: 'countdown', target: { kind: 'birthday', memberId: null } });
		expect(
			understand({ intent: 'countdown', countdown: 'special', countdown_ref: 'countdown:zoo' })
				?.intent
		).toEqual({ kind: 'countdown', target: { kind: 'special', key: 'countdown:zoo' } });
		expect(
			understand({ intent: 'countdown', countdown: 'special', countdown_ref: 'countdown:mond' })
				?.intent
		).toEqual({ kind: 'countdown', target: { kind: 'next' } });
		expect(
			understand({ intent: 'countdown', countdown: 'holiday', countdown_ref: 'weihnachten' })
				?.intent
		).toEqual({ kind: 'countdown', target: { kind: 'holiday', title: 'Weihnachten' } });
		expect(
			understand({ intent: 'countdown', countdown: 'holiday', countdown_ref: 'Ramadan' })?.intent
		).toEqual({ kind: 'countdown', target: { kind: 'next' } });
		expect(understand({ intent: 'countdown', countdown: 'next' })?.intent).toEqual({
			kind: 'countdown',
			target: { kind: 'next' }
		});
	});

	it('Sprecher und erwähnte Person', () => {
		const a = understand({ intent: 'points', member: 'paul', speaker: 'emma' });
		expect(a).toEqual({
			intent: { kind: 'points' },
			speakerId: 'paul',
			mentionedIds: ['paul', 'emma']
		});
		const b = understand({ intent: 'chores.list', speaker: 'emma' });
		expect(b?.speakerId).toBe('emma');
		const c = understand({ intent: 'time', speaker: 'unbekannt', member: ' ' });
		expect(c).toEqual({ intent: { kind: 'time' }, speakerId: null, mentionedIds: [] });
	});

	it('Aufgaben nur von heute, höchstens drei', () => {
		const r = understand({
			intent: 'chores.done',
			speaker: 'emma',
			chore_ids: ['teeth', 'teeth', 'fremd', 4, 'room']
		});
		expect(r?.intent).toEqual({ kind: 'chores.done', choreIds: ['teeth', 'room'] });
		expect(r?.speakerId).toBe('emma');
		expect(understand({ intent: 'chores.done', member: 'paul', chore_ids: 'teeth' })).toEqual({
			intent: { kind: 'chores.done', choreIds: [] },
			speakerId: 'paul',
			mentionedIds: ['paul']
		});
	});

	it('Einkaufsliste: Artikel säubern, Liste prüfen', () => {
		const r = understand({
			intent: 'shopping.add',
			items: ['  2   Gurken ', '', 7, 'x'.repeat(100), 'a', 'b', 'c', 'd'],
			list_id: 'drog'
		});
		expect(r?.intent).toEqual({
			kind: 'shopping.add',
			items: ['2 Gurken', 'x'.repeat(80), 'a', 'b', 'c'],
			listId: 'drog'
		});
		expect(
			understand({ intent: 'shopping.add', items: ['Milch'], list_id: 'boese' })?.intent
		).toEqual({
			kind: 'shopping.add',
			items: ['Milch'],
			listId: null
		});
		expect(understand({ intent: 'shopping.add', items: [' '] })?.intent).toEqual({
			kind: 'unknown'
		});
		expect(understand({ intent: 'shopping.add', items: 'Milch' })?.intent).toEqual({
			kind: 'unknown'
		});
		expect(understand({ intent: 'shopping.read', list_id: 'super' })?.intent).toEqual({
			kind: 'shopping.read',
			listId: 'super'
		});
	});

	it('Wer ist dran und Familien-Glas', () => {
		expect(understand({ intent: 'turn', turn_id: 'front' })?.intent).toEqual({
			kind: 'turn',
			turnId: 'front'
		});
		expect(understand({ intent: 'turn', turn_id: 'fremd' })?.intent).toEqual({
			kind: 'turn',
			turnId: null
		});
		expect(understand({ intent: 'turn' })?.intent).toEqual({ kind: 'turn', turnId: null });
		expect(
			toUnderstanding({ ...empty, intent: 'turn', turn_id: 'front' }, { ...ctx, turns: undefined })
				?.intent
		).toEqual({ kind: 'turn', turnId: null });
		expect(understand({ intent: 'jar' })?.intent).toEqual({ kind: 'jar' });
	});

	it('einfache Absichten', () => {
		for (const kind of ['help', 'cancel', 'thanks', 'repeat', 'time', 'date', 'unknown'])
			expect(understand({ intent: kind })?.intent).toEqual({ kind });
	});
});

describe('Befehle aus dem Register', () => {
	it('nimmt nur bekannte Aktionen und gültige Angaben', () => {
		expect(
			understand({
				intent: 'command',
				command_id: 'deadline.add',
				command_args: [
					{ name: 'text', value: 'Reisepass verlängern' },
					{ name: 'day', value: '2027-03-15' },
					{ name: 42, value: 'x' }
				]
			})?.intent
		).toEqual({
			kind: 'command',
			id: 'deadline.add',
			args: [
				{ name: 'text', value: 'Reisepass verlängern' },
				{ name: 'day', value: '2027-03-15' }
			]
		});
		expect(understand({ intent: 'command', command_id: 'go.home' })?.intent).toEqual({
			kind: 'unknown'
		});
		expect(understand({ intent: 'command', command_id: 'rm -rf' })?.intent).toEqual({
			kind: 'unknown'
		});
		expect(JSON.stringify(AI_SCHEMA)).toContain('event.move');
	});
});

describe('Regeln verstehen mehr Alltagssprache', () => {
	const parse = (text: string) => parseUtterance(text, ctx).intent;
	it.each([
		['Wie bitte?', { kind: 'repeat' }],
		['Was hast du gesagt?', { kind: 'repeat' }],
		['Sag das noch mal', { kind: 'repeat' }],
		['Wir haben keine Milch mehr', { kind: 'shopping.add', items: ['Milch'], listId: null }],
		['Der Kaffee ist alle', { kind: 'shopping.add', items: ['Kaffee'], listId: null }],
		['Ich habe keine Lust mehr', { kind: 'unknown' }],
		['Ich gehe gleich einkaufen', { kind: 'shopping.read', listId: null }],
		['Kannst du Brot aufschreiben', { kind: 'shopping.add', items: ['Brot'], listId: null }],
		['Was soll ich morgen anziehen?', { kind: 'weather', day: 1 }],
		['Brauche ich einen Regenschirm?', { kind: 'weather', day: 0 }],
		['Was koche ich heute?', { kind: 'meal', day: 0, slot: null }]
	])('%s', (text, expected) => {
		expect(parse(text)).toEqual(expected);
	});

	it('Wetter am Wochenende', () => {
		expect(parse('Wie wird das Wetter am Wochenende?')).toEqual({ kind: 'weather', day: 5 });
		expect(parse('Was soll ich mitbringen?')).not.toMatchObject({ kind: 'shopping.add' });
	});
});

describe('Wissensfragen, Witze, Geschichten von der KI', () => {
	it('ask: die Frage setzt der Server aus dem Satz ein', () => {
		expect(understand({ intent: 'ask' })?.intent).toEqual({ kind: 'ask', question: '' });
	});
	it('story: Thema wird bereinigt und begrenzt', () => {
		expect(understand({ intent: 'story', topic: '  ein   Drache ' })?.intent).toEqual({
			kind: 'story',
			topic: 'ein Drache'
		});
		expect(understand({ intent: 'story', topic: null })?.intent).toEqual({
			kind: 'story',
			topic: null
		});
		const long = understand({ intent: 'story', topic: 'x'.repeat(200) })?.intent;
		expect(long?.kind === 'story' && long.topic?.length).toBe(80);
	});
	it('joke', () => {
		expect(understand({ intent: 'joke' })?.intent).toEqual({ kind: 'joke' });
	});
	it('Schema kennt das Thema', () => {
		expect(AI_SCHEMA.required).toContain('topic');
		expect(AI_SCHEMA.properties.intent.enum).toEqual(
			expect.arrayContaining(['ask', 'joke', 'story'])
		);
	});
});

describe('Essensvorschläge von der KI', () => {
	it('mealplan: ohne Tag für die nächsten Tage', () => {
		expect(understand({ intent: 'mealplan', day: 0 })?.intent).toEqual({
			kind: 'mealplan',
			day: null
		});
		expect(understand({ intent: 'mealplan', day: 2 })?.intent).toEqual({
			kind: 'mealplan',
			day: 2
		});
	});
});
