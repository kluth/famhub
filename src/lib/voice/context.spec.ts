import { describe, expect, it } from 'vitest';
import { isFollowUp, stripEcho, withContext, type VoiceMemory } from './context';
import {
	dayOffset,
	extractMissing,
	mentionedDay,
	parseUtterance,
	type VoiceContext,
	type VoiceIntent
} from './intents';
import { tokenize } from './text';

const ctx: VoiceContext = {
	today: '2026-12-21', // Montag
	members: [
		{ id: 'emma', name: 'Emma' },
		{ id: 'paul', name: 'Paul' }
	],
	chores: [{ id: 'teeth', title: 'Zähne putzen' }],
	lists: [
		{ id: 'super', name: 'Supermarkt' },
		{ id: 'drog', name: 'Drogerie' }
	],
	specials: [],
	wakeWord: 'hallo tablet'
};

const memo = (last: VoiceIntent, speakerId: string | null = null): VoiceMemory => ({
	last,
	say: 'Vorherige Antwort.',
	speakerId
});
const follow = (text: string, memory: VoiceMemory | null) =>
	withContext(parseUtterance(text, ctx), text, memory, ctx);

describe('Nachfragen erkennen', () => {
	it.each([
		[['und', 'morgen'], 'explicit'],
		[['auch', 'brot'], 'explicit'],
		[['was', 'ist', 'mit', 'paul'], 'explicit'],
		[['wie', 'sieht', 'es', 'mit', 'morgen', 'aus'], 'explicit'],
		[['morgen'], 'short'],
		[['zwei', 'gurken', 'bitte'], 'short'],
		[['das', 'war', 'ein', 'test'], false],
		[['ja'], false],
		[['danke'], false],
		[['ja', 'klar'], 'short'],
		[['na', 'ja'], 'short'],
		[['also', 'was', 'ist', 'mit', 'paul', 'heute'], false],
		[[], false],
		[['was', 'gibt', 'es', 'heute', 'zu', 'essen'], false]
	])('%j → %s', (words, expected) => {
		expect(isFollowUp(words)).toBe(expected);
	});
});

describe('Nachfragen beziehen sich auf den letzten Satz', () => {
	it('ohne Gedächtnis bleibt alles, wie es ist', () => {
		expect(follow('Und morgen?', null).intent).toEqual({ kind: 'unknown' });
	});

	it('Wetter: „Und morgen?“, „Und übermorgen?“', () => {
		const m = memo({ kind: 'weather', day: 0 });
		expect(follow('Und morgen?', m).intent).toEqual({ kind: 'weather', day: 1 });
		expect(follow('und übermorgen', m).intent).toEqual({ kind: 'weather', day: 2 });
		expect(follow('Und am Mittwoch?', memo({ kind: 'agenda', day: 0 })).intent).toEqual({
			kind: 'agenda',
			day: 2
		});
		expect(follow('Und heute?', memo({ kind: 'agenda', day: 3 })).intent).toEqual({
			kind: 'agenda',
			day: 0
		});
	});

	it('ohne neues Detail keine Änderung', () => {
		expect(follow('Und?', memo({ kind: 'weather', day: 0 })).intent).toEqual({ kind: 'unknown' });
		expect(follow('Und?', memo({ kind: 'meal', day: 0, slot: null })).intent.kind).toBe('unknown');
		expect(follow('Und Brot?', memo({ kind: 'points' })).intent.kind).toBe('unknown');
		expect(follow('Und Brot?', memo({ kind: 'waste', type: null })).intent.kind).toBe('unknown');
		expect(follow('Und Brot?', memo({ kind: 'time' })).intent.kind).toBe('unknown');
		expect(
			follow('Und Brot?', memo({ kind: 'countdown', target: { kind: 'next' } })).intent.kind
		).toBe('unknown');
	});

	it('Essen: Tag und Mahlzeit', () => {
		const m = memo({ kind: 'meal', day: 0, slot: 'lunch' });
		expect(follow('Und abends?', m).intent).toEqual({ kind: 'meal', day: 0, slot: 'dinner' });
		expect(follow('Und morgen?', m).intent).toEqual({ kind: 'meal', day: 1, slot: null });
		expect(follow('und morgen mittag', m).intent).toEqual({ kind: 'meal', day: 1, slot: 'lunch' });
		expect(
			follow('und zum Mittagessen', memo({ kind: 'meal', day: 2, slot: 'dinner' })).intent
		).toEqual({
			kind: 'meal',
			day: 2,
			slot: 'lunch'
		});
	});

	it('„Und Paul?“ nach Punkten oder Aufgaben', () => {
		const p = follow('Und Paul?', memo({ kind: 'points' }, 'emma'));
		expect(p.intent).toEqual({ kind: 'points' });
		expect(p.speakerId).toBe('paul');
		const c = follow('Was ist mit Emma?', memo({ kind: 'chores.list' }));
		expect(c.intent).toEqual({ kind: 'chores.list' });
		expect(c.speakerId).toBe('emma');
		// Sich vorstellen bleibt eine Begrüßung
		const g = follow('Ich bin Paul', memo({ kind: 'points' }));
		expect(g.intent).toEqual({ kind: 'greet' });
		expect(g.speakerId).toBe('paul');
	});

	it('Countdown: anderer Geburtstag oder Feiertag', () => {
		const m = memo({ kind: 'countdown', target: { kind: 'birthday', memberId: null } });
		expect(follow('Und Paul?', m).intent).toEqual({
			kind: 'countdown',
			target: { kind: 'birthday', memberId: 'paul' }
		});
		expect(follow('Und bis Ostern?', m).intent).toEqual({
			kind: 'countdown',
			target: { kind: 'holiday', title: 'Ostern' }
		});
	});

	it('Müll: andere Tonne', () => {
		expect(follow('Und die Papiertonne?', memo({ kind: 'waste', type: 'bio' })).intent).toEqual({
			kind: 'waste',
			type: 'paper'
		});
	});

	it('Einkaufsliste: „Und Brot“ kommt auf dieselbe Liste', () => {
		const m = memo({ kind: 'shopping.add', items: ['Milch'], listId: 'drog' });
		expect(follow('Und Brot', m).intent).toEqual({
			kind: 'shopping.add',
			items: ['Brot'],
			listId: 'drog'
		});
		expect(follow('und zwei Gurken und Käse', m).intent).toEqual({
			kind: 'shopping.add',
			items: ['zwei Gurken', 'Käse'],
			listId: 'drog'
		});
		// Ein Name ist keine Zutat
		expect(follow('Und Paul?', m).intent.kind).toBe('greet');
	});

	it('Einkaufsliste lesen: andere Liste', () => {
		const m = memo({ kind: 'shopping.read', listId: null });
		expect(follow('Und die Drogerie?', m).intent).toEqual({
			kind: 'shopping.read',
			listId: 'drog'
		});
		expect(follow('Und Brot?', m).intent.kind).toBe('unknown');
	});

	it('nur echte Nachfragen nutzen den Zusammenhang', () => {
		const m = memo({ kind: 'weather', day: 0 });
		// Lang und ohne „und“: kein Bezug, auch wenn ein Tag vorkommt
		expect(follow('Der Hund bellt morgen bestimmt wieder so laut', m).intent).toEqual({
			kind: 'unknown'
		});
		expect(follow('Und mittags?', memo({ kind: 'meal', day: 1, slot: null })).intent).toEqual({
			kind: 'meal',
			day: 1,
			slot: 'lunch'
		});
		// Neuer Tag im Satz gilt, auch bei gleicher Absicht
		expect(
			follow('Und morgen zum Mittagessen?', memo({ kind: 'meal', day: 2, slot: 'dinner' })).intent
		).toEqual({ kind: 'meal', day: 1, slot: 'lunch' });
		// Andere Absicht übernimmt den Tag nicht
		expect(follow('Und was gibt es zu essen?', memo({ kind: 'weather', day: 1 })).intent).toEqual({
			kind: 'meal',
			day: 0,
			slot: null
		});
		expect(follow('Und?', memo({ kind: 'points' })).intent).toEqual({ kind: 'unknown' });
		expect(follow('Und?', memo({ kind: 'chores.list' })).speakerId).toBeNull();
		expect(
			follow('Und?', memo({ kind: 'countdown', target: { kind: 'birthday', memberId: null } }))
				.intent
		).toEqual({ kind: 'unknown' });
		expect(
			follow('Und?', memo({ kind: 'shopping.add', items: ['Milch'], listId: null })).intent
		).toEqual({ kind: 'unknown' });
		expect(
			follow(
				'Und Shampoo auf die Drogerieliste',
				memo({ kind: 'shopping.add', items: ['Milch'], listId: 'super' })
			).intent
		).toEqual({ kind: 'shopping.add', items: ['Shampoo'], listId: 'drog' });
	});

	it('für sich verständliche Sätze gehen vor', () => {
		const m = memo({ kind: 'weather', day: 0 });
		expect(follow('Und was gibt es morgen zu essen?', m).intent).toEqual({
			kind: 'meal',
			day: 1,
			slot: null
		});
		// Keine Nachfrage, obwohl unbekannt
		expect(follow('Der Hund bellt schon wieder so laut', m).intent).toEqual({ kind: 'unknown' });
	});
});

describe('Tage im Satz', () => {
	const w = (text: string) => tokenize(text).map((t) => t.norm);
	it.each([
		['heute', 0],
		['jetzt gleich', 0],
		['nachher', 0],
		['morgen', 1],
		['morgen gleich', 1],
		['übermorgen', 2],
		['am mittwoch', 2],
		['montags', 0],
		['am wochenende', 5],
		['irgendwann', null]
	])('%s → %s', (text, expected) => {
		expect(mentionedDay(w(text), ctx.today)).toBe(expected);
	});

	it('Wochenende am Samstag und Sonntag ist heute', () => {
		expect(dayOffset(['wochenende'], '2026-12-26')).toBe(0);
		expect(dayOffset(['wochenende'], '2026-12-27')).toBe(0);
		expect(dayOffset(['wochenende'], '2026-12-25')).toBe(1);
	});
});

describe('Etwas ist alle', () => {
	const items = (text: string) => extractMissing(tokenize(text));
	it.each([
		['Wir haben keine Milch mehr', ['Milch']],
		['Es gibt keinen Käse mehr', ['Käse']],
		['Der Kaffee ist alle', ['Kaffee']],
		['Das Klopapier ist leer', ['Klopapier']],
		['Die Eier sind aufgebraucht', ['Eier']],
		['keine mehr', []],
		['Ist alle', []],
		['Das ist alles', []],
		['Wir haben noch Milch', []]
	])('%s', (text, expected) => {
		expect(items(text)).toEqual(expected);
	});
});

describe('Nachhören: „Ja, und Brot“ und mitgehörte eigene Antwort', () => {
	const added = memo({ kind: 'shopping.add', items: ['Nudeln'], listId: null });
	it('Zustimmung und Füllwörter vor dem Artikel fallen weg', () => {
		for (const text of ['Ja, und Brot.', 'Genau, und Brot', 'Und dann noch Brot.', 'Außerdem Brot'])
			expect(follow(text, added).intent, text).toEqual({
				kind: 'shopping.add',
				items: ['Brot'],
				listId: null
			});
		expect(follow('Ja', added).intent.kind).toBe('unknown');
	});
	it('Ende der eigenen Antwort am Anfang wird abgeschnitten', () => {
		const said = 'Okay. Nudeln steht jetzt auf der Liste Supermarkt.';
		expect(stripEcho('Liste Supermarkt. Und Brot.', said)).toBe('Und Brot.');
		expect(stripEcho('Okay. Nudeln steht jetzt. Und Brot.', said)).toBe('Und Brot.');
		// Nur ganze Sätze, und nie alles
		expect(stripEcho('Supermarkt und Brot.', said)).toBe('Supermarkt und Brot.');
		expect(stripEcho('Liste Supermarkt.', said)).toBe('Liste Supermarkt.');
		expect(stripEcho('Und Brot.', said)).toBe('Und Brot.');
		expect(stripEcho('Und Brot.', null)).toBe('Und Brot.');
		const echo = stripEcho('Liste Supermarkt. Und Brot.', said);
		expect(follow(echo, added).intent).toEqual({
			kind: 'shopping.add',
			items: ['Brot'],
			listId: null
		});
	});
});
