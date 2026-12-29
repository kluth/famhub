import { describe, expect, it } from 'vitest';
import {
	ampelState,
	availableIn,
	durationText,
	eveningWindow,
	everyoneVoted,
	giftIdeasFor,
	inEvening,
	isOutingSetting,
	isOver,
	minutesUntil,
	parseOptions,
	pollOpen,
	shieldKidVotes,
	rainyDay,
	resultText,
	sameDaysBefore,
	sniffAudio,
	tally,
	weekendOf,
	weekendPick,
	wishForViewer,
	yearsAgo,
	yearsAgoText
} from './together';

describe('Abstimmungen', () => {
	it('liest Antworten aus Zeilen oder Kommas, ohne Doppelte und Leeres', () => {
		expect(parseOptions('Pizza\n  Nudeln \n\npizza\nPfannkuchen')).toEqual([
			'Pizza',
			'Nudeln',
			'Pfannkuchen'
		]);
		expect(parseOptions('Zoo, Schwimmbad; Spielplatz')).toEqual([
			'Zoo',
			'Schwimmbad',
			'Spielplatz'
		]);
		// In Zeilen bleiben Kommas Teil der Antwort
		expect(parseOptions('Pizza, groß\nNudeln')).toEqual(['Pizza, groß', 'Nudeln']);
		expect(parseOptions('x'.repeat(80))[0]).toHaveLength(60);
	});

	it('zählt Stimmen und findet die Spitze', () => {
		const t = tally(['A', 'B', 'C'], [{ choice: 0 }, { choice: 1 }, { choice: 1 }, { choice: 7 }]);
		expect(t).toEqual({ counts: [1, 2, 0], total: 3, leaders: [1] });
		expect(resultText(['A', 'B', 'C'], t)).toBe('B gewinnt (2 von 3 Stimmen)');
	});

	it('meldet Gleichstand und keine Stimmen', () => {
		const opts = ['Pizza', 'Nudeln', 'Reis'];
		expect(resultText(opts, tally(opts, [{ choice: 0 }, { choice: 1 }]))).toBe(
			'Unentschieden: Pizza und Nudeln'
		);
		expect(resultText(opts, tally(opts, [{ choice: 0 }, { choice: 1 }, { choice: 2 }]))).toBe(
			'Unentschieden: Pizza, Nudeln und Reis'
		);
		expect(resultText(opts, tally(opts, []))).toBe('Keine Stimmen abgegeben.');
		expect(tally(opts, []).leaders).toEqual([]);
	});

	it('ist offen bis zum Ende oder bis sie beendet wurde', () => {
		const now = new Date('2026-12-23T10:00:00Z');
		expect(pollOpen({ closesAt: null, closedAt: null }, now)).toBe(true);
		expect(pollOpen({ closesAt: '2026-12-23T10:00:01Z', closedAt: null }, now)).toBe(true);
		expect(pollOpen({ closesAt: '2026-12-23T10:00:00Z', closedAt: null }, now)).toBe(false);
		expect(pollOpen({ closesAt: null, closedAt: new Date(0) }, now)).toBe(false);
	});

	it('weiß, wann alle abgestimmt haben', () => {
		expect(everyoneVoted(['a', 'b'], [{ memberId: 'a' }])).toBe(false);
		expect(everyoneVoted(['a', 'b'], [{ memberId: 'b' }, { memberId: 'a' }])).toBe(true);
		expect(everyoneVoted([], [])).toBe(false);
	});
});

describe('Ausflüge', () => {
	const idea = (o: Partial<Parameters<typeof weekendPick>[0][number]> & { id: string }) => ({
		title: o.id,
		setting: 'any',
		startOn: null,
		endOn: null,
		fans: [],
		doneOn: null,
		...o
	});

	it('kennt das kommende Wochenende', () => {
		expect(weekendOf('2026-12-23')).toEqual({ from: '2026-12-26', to: '2026-12-27' }); // Mi
		expect(weekendOf('2026-12-26')).toEqual({ from: '2026-12-26', to: '2026-12-27' }); // Sa
		expect(weekendOf('2026-12-27')).toEqual({ from: '2026-12-27', to: '2026-12-27' }); // So
		expect(weekendOf('2026-12-28')).toEqual({ from: '2027-01-02', to: '2027-01-03' }); // Mo
	});

	it('prüft Zeitraum, Ende und Wetter-Art', () => {
		expect(availableIn({ startOn: null, endOn: null }, '2026-12-26', '2026-12-27')).toBe(true);
		expect(availableIn({ startOn: '2026-12-27', endOn: null }, '2026-12-26', '2026-12-27')).toBe(
			true
		);
		expect(availableIn({ startOn: '2026-12-28', endOn: null }, '2026-12-26', '2026-12-27')).toBe(
			false
		);
		expect(availableIn({ startOn: null, endOn: '2026-12-25' }, '2026-12-26', '2026-12-27')).toBe(
			false
		);
		expect(isOver({ endOn: '2026-12-22' }, '2026-12-23')).toBe(true);
		expect(isOver({ endOn: '2026-12-23' }, '2026-12-23')).toBe(false);
		expect(isOver({ endOn: null }, '2026-12-23')).toBe(false);
		expect(isOutingSetting('indoor')).toBe(true);
		expect(isOutingSetting('space')).toBe(false);
	});

	it('nimmt zuerst Veranstaltungen, die bald enden', () => {
		const pick = weekendPick(
			[
				idea({ id: 'Zoo', fans: ['a', 'b', 'c'] }),
				idea({ id: 'Weihnachtsmarkt', endOn: '2026-12-27' }),
				idea({ id: 'Eisbahn', endOn: '2027-02-01' })
			],
			'2026-12-23',
			null
		);
		expect(pick?.id).toBe('Weihnachtsmarkt');
	});

	it('lässt bei Regen Draußen-Ideen weg und bevorzugt Drinnen', () => {
		const list = [
			idea({ id: 'Spielplatz', setting: 'outdoor', fans: ['a'] }),
			idea({ id: 'Museum', setting: 'indoor' }),
			idea({ id: 'Kino', setting: 'any' })
		];
		expect(weekendPick(list, '2026-12-23', { rainy: true })?.id).toBe('Museum');
		expect(weekendPick(list, '2026-12-23', { rainy: false })?.id).toBe('Spielplatz');
	});

	it('schiebt kürzlich Gemachtes nach hinten und gibt null ohne Kandidaten', () => {
		const list = [
			idea({ id: 'Zoo', fans: ['a', 'b'], doneOn: '2026-12-01' }),
			idea({ id: 'Bücherei' })
		];
		expect(weekendPick(list, '2026-12-23', null)?.id).toBe('Bücherei');
		expect(
			weekendPick([idea({ id: 'Wald', setting: 'outdoor' })], '2026-12-23', { rainy: true })
		).toBeNull();
		expect(weekendPick([], '2026-12-23', null)).toBeNull();
	});

	it('erkennt Regen an Code oder Wahrscheinlichkeit', () => {
		expect(rainyDay({ code: 61 })).toBe(true);
		expect(rainyDay({ code: 1, precipitationProbability: 70 })).toBe(true);
		expect(rainyDay({ code: 1, precipitationProbability: 20 })).toBe(false);
		expect(rainyDay({ code: 0 })).toBe(false);
	});
});

describe('Wunschzettel', () => {
	const wish = { id: 'w', memberId: 'lina', reservedBy: 'mama' };
	const lina = { id: 'lina', role: 'child' as const };
	const ben = { id: 'ben', role: 'child' as const };
	const papa = { id: 'papa', role: 'parent' as const };
	const mama = { id: 'mama', role: 'parent' as const };

	it('verrät auf dem eigenen Zettel nicht, wer etwas besorgt', () => {
		expect(wishForViewer(wish, lina)).toMatchObject({ reserved: false, reservedBy: null });
		expect(wishForViewer(wish, null)).toMatchObject({ reserved: false, reservedBy: null });
		expect(wishForViewer(wish, papa)).toMatchObject({
			reserved: true,
			reservedBy: 'mama',
			mine: false
		});
		expect(wishForViewer(wish, mama)).toMatchObject({ reserved: true, mine: true });
	});

	it('verrät Geschwistern nicht, was die Eltern besorgen', () => {
		expect(wishForViewer(wish, ben)).toMatchObject({ reserved: false, reservedBy: null });
		const fromBen = { ...wish, reservedBy: 'ben' };
		expect(wishForViewer(fromBen, ben)).toMatchObject({ reserved: true, mine: true });
	});

	it('zeigt Geschenkideen nie der beschenkten Person und am Tablet nur angemeldet', () => {
		const ideas = [
			{ id: '1', forMemberId: 'lina', byMemberId: 'mama' },
			{ id: '2', forMemberId: 'papa', byMemberId: 'lina' },
			{ id: '3', forMemberId: 'ben', byMemberId: 'papa' }
		];
		expect(giftIdeasFor(ideas, lina).map((i) => i.id)).toEqual(['2']);
		expect(giftIdeasFor(ideas, mama).map((i) => i.id)).toEqual(['1', '2', '3']);
		// Kinder sehen nur ihre eigenen Ideen – nicht, was Mama für Lina plant
		expect(giftIdeasFor(ideas, ben).map((i) => i.id)).toEqual([]);
		expect(giftIdeasFor(ideas, null)).toEqual([]);
	});
});

describe('Heute vor einem Jahr', () => {
	it('zählt Jahre am selben Kalendertag', () => {
		expect(yearsAgo('2025-12-23', '2026-12-23')).toBe(1);
		expect(yearsAgo('2019-12-23', '2026-12-23')).toBe(7);
		expect(yearsAgo('2026-12-23', '2026-12-23')).toBeNull();
		expect(yearsAgo('2025-12-22', '2026-12-23')).toBeNull();
	});

	it('zeigt den 29. Februar in anderen Jahren am 28.', () => {
		expect(yearsAgo('2024-02-29', '2026-02-28')).toBe(2);
		expect(yearsAgo('2024-02-29', '2028-02-28')).toBeNull();
		expect(sameDaysBefore('2026-02-28', 2)).toEqual([
			'2025-02-28',
			'2025-02-29',
			'2024-02-28',
			'2024-02-29'
		]);
	});

	it('liefert die Tage für die Abfrage und den Text', () => {
		expect(sameDaysBefore('2026-12-23', 3)).toEqual(['2025-12-23', '2024-12-23', '2023-12-23']);
		expect(yearsAgoText(1)).toBe('Heute vor einem Jahr');
		expect(yearsAgoText(3)).toBe('Heute vor 3 Jahren');
	});
});

describe('Sprachnachrichten', () => {
	const head = (...b: number[]) => new Uint8Array([...b, ...new Array<number>(12).fill(0)]);

	it('erkennt WebM, Ogg und MP4 an den ersten Bytes', () => {
		expect(sniffAudio(head(0x1a, 0x45, 0xdf, 0xa3))).toBe('audio/webm');
		expect(sniffAudio(head(0x4f, 0x67, 0x67, 0x53))).toBe('audio/ogg');
		expect(sniffAudio(head(0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70))).toBe('audio/mp4');
		expect(sniffAudio(head(0x89, 0x50, 0x4e, 0x47))).toBeNull();
		expect(sniffAudio(new Uint8Array([0x1a, 0x45]))).toBeNull();
	});

	it('schreibt die Dauer als Minuten:Sekunden', () => {
		expect(durationText(7_000)).toBe('0:07');
		expect(durationText(102_400)).toBe('1:42');
		expect(durationText(0)).toBe('0:01');
	});
});

describe('Abendroutine und Ampel', () => {
	it('rechnet das Abendfenster', () => {
		const win = eveningWindow('19:30', 45);
		expect(win).toEqual({ from: '18:45', bedtime: '19:30', until: '20:00' });
		expect(inEvening(win, '18:44')).toBe(false);
		expect(inEvening(win, '18:45')).toBe(true);
		expect(inEvening(win, '19:59')).toBe(true);
		expect(inEvening(win, '20:00')).toBe(false);
		expect(inEvening(eveningWindow('23:50', 30), '23:55')).toBe(false); // über Mitternacht
		expect(minutesUntil('19:30', '19:10')).toBe(20);
		expect(minutesUntil('19:30', '19:40')).toBe(-10);
	});

	// Mi 23.12.2026, Do 24.12.2026; Aufstehzeiten Mo–So
	const wake = ['06:30', '06:30', '06:30', '06:45', '06:30', '07:30', '07:30'];

	it('ist nachts rot und zeigt die Aufstehzeit von morgen', () => {
		expect(ampelState(wake, 15, '2026-12-23', '20:00')).toEqual({ state: 'red', wake: '06:45' });
		expect(ampelState(wake, 15, '2026-12-24', '03:00')).toEqual({ state: 'red', wake: '06:45' });
	});

	it('wird kurz vorher gelb und ab der Zeit grün, später aus', () => {
		expect(ampelState(wake, 15, '2026-12-24', '06:29')?.state).toBe('red');
		expect(ampelState(wake, 15, '2026-12-24', '06:30')?.state).toBe('yellow');
		expect(ampelState(wake, 15, '2026-12-24', '06:44')?.state).toBe('yellow');
		expect(ampelState(wake, 15, '2026-12-24', '06:45')?.state).toBe('green');
		expect(ampelState(wake, 15, '2026-12-24', '07:44')?.state).toBe('green');
		expect(ampelState(wake, 15, '2026-12-24', '07:45')).toBeNull();
	});

	it('bleibt aus, wo keine Zeit eingetragen ist', () => {
		const none = ['06:30', '', '', '', '', '', ''];
		expect(ampelState(none, 15, '2026-12-23', '05:00')).toBeNull();
		expect(ampelState(none, 0, '2026-12-27', '19:00')).toEqual({ state: 'red', wake: '06:30' });
		expect(ampelState(none, 0, '2026-12-28', '06:29')?.state).toBe('red');
		expect(ampelState(none, 0, '2026-12-28', '06:30')?.state).toBe('green');
	});
});

describe('Kinderstimmen bleiben privat (P18)', () => {
	const votes = [
		{ memberId: 'mama', choice: 0 },
		{ memberId: 'lina', choice: 1 },
		{ memberId: 'ben', choice: 1 }
	];
	it('andere sehen nur, dass ein Kind abgestimmt hat', () => {
		expect(shieldKidVotes(votes, ['lina', 'ben'], 'mama')).toEqual({
			voters: ['mama', 'lina', 'ben'],
			votes: [
				{ memberId: 'mama', choice: 0, kid: false },
				{ memberId: null, choice: 1, kid: true },
				{ memberId: null, choice: 1, kid: true }
			]
		});
	});
	it('das Kind sieht die eigene Wahl', () => {
		const shown = shieldKidVotes(votes, ['lina', 'ben'], 'lina').votes;
		expect(shown[1]).toEqual({ memberId: 'lina', choice: 1, kid: true });
		expect(shown[2].memberId).toBeNull();
		expect(shieldKidVotes(votes, ['lina'], null).votes[1].memberId).toBeNull();
	});
});
