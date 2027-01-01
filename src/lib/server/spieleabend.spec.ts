import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	advance,
	closeRoom,
	draw,
	joinRoom,
	leaderOf,
	leaveRoom,
	openRoom,
	pickFigure,
	playerByToken,
	react,
	resetRooms,
	roomByCode,
	roomOfDevice,
	roomView,
	startGame,
	submitAnswer,
	submitGuess,
	subscribeRoom,
	ROOM_IDLE_MS
} from './spieleabend';
import { AVATARS, MAX_PLAYERS } from '#lib/spieleabend.js';

afterEach(() => {
	resetRooms();
	vi.useRealTimers();
});

function join(room: ReturnType<typeof openRoom>, name: string) {
	const p = joinRoom(room, { name, avatar: 'robo' });
	if (typeof p === 'string') throw new Error(p);
	return p;
}

describe('Spieleabend-Räume', () => {
	it('ein Raum je Gerät, wiederfindbar per Code', () => {
		const room = openRoom('fam', 'dev');
		expect(openRoom('fam', 'dev')).toBe(room);
		expect(roomByCode(room.code)).toBe(room);
		expect(roomOfDevice('dev')).toBe(room);
		expect(roomByCode('XXXX')).toBeNull();
		expect(roomByCode('nope')).toBeNull();
		closeRoom(room.code);
		expect(roomByCode(room.code)).toBeNull();
	});

	it('verschwindet nach langer Ruhe', () => {
		vi.useFakeTimers();
		const room = openRoom('fam', 'dev');
		vi.advanceTimersByTime(ROOM_IDLE_MS + 1000);
		expect(roomByCode(room.code)).toBeNull();
	});

	it('beitreten, Spielleitung, Namen eindeutig, Obergrenze', () => {
		const room = openRoom('fam', 'dev');
		const a = join(room, 'Lina');
		const b = join(room, 'lina');
		expect(b.name).toBe('lina 2');
		expect(leaderOf(room)).toBe(a);
		expect(playerByToken(room, a.token)).toBe(a);
		expect(playerByToken(room, 'falsch')).toBeNull();
		expect(playerByToken(room, undefined)).toBeNull();
		leaveRoom(room, a.id);
		expect(leaderOf(room)).toBe(b);
		for (let i = room.players.length; i < MAX_PLAYERS; i++) join(room, `P${i}`);
		expect(typeof joinRoom(room, { name: 'Zu viel', avatar: 'x' })).toBe('string');
		// Jede Figur gibt es nur einmal
		const figures = room.players.map((p) => p.avatar);
		expect(new Set(figures).size).toBe(figures.length);
	});

	it('meldet Änderungen an Zuhörer', () => {
		const room = openRoom('fam', 'dev');
		const seen = vi.fn();
		const off = subscribeRoom(room.code, seen);
		join(room, 'Ben');
		expect(seen).toHaveBeenCalledTimes(1);
		off();
		join(room, 'Mia');
		expect(seen).toHaveBeenCalledTimes(1);
	});

	it('Quiz: Antworten, Auflösung sobald alle da sind, Punkte, Siegerehrung', () => {
		const room = openRoom('fam', 'dev');
		const a = join(room, 'Lina');
		const b = join(room, 'Ben');
		expect(startGame(room, 'quiz', 3, 'alle', () => 0.5)).toBeNull();
		expect(room.phase).toBe('intro');
		expect(room.say?.text).toContain(room.rounds[0].q.q);
		expect(submitAnswer(room, a, 0)).toMatch(/Moment/);
		advance(room);
		expect(room.phase).toBe('question');
		expect(room.rounds).toHaveLength(3);
		const hidden = roomView(room, { host: true, player: null });
		expect(hidden.reveal).toBeNull();
		expect(JSON.stringify(hidden)).not.toContain('"answer":');
		const round = room.rounds[0];
		if (round.kind !== 'quiz') throw new Error('quiz erwartet');
		expect(submitAnswer(room, a, 9)).toBe('Ungültige Antwort.');
		expect(submitAnswer(room, a, round.q.answer)).toBeNull();
		expect(submitAnswer(room, a, round.q.answer)).toBe('Du hast schon geantwortet.');
		expect(room.phase).toBe('question');
		expect(submitAnswer(room, b, (round.q.answer + 1) % 4)).toBeNull();
		expect(room.phase).toBe('reveal');
		expect(a.score).toBeGreaterThan(900);
		expect(b.score).toBe(0);
		const shown = roomView(room, { host: false, player: a });
		expect(shown.reveal).toMatchObject({ kind: 'quiz', answer: round.q.answer });
		expect(shown.me?.gained).toBe(a.score);
		expect(shown.me?.leader).toBe(true);
		advance(room);
		expect(room.round).toBe(1);
		expect(room.phase).toBe('intro');
		advance(room);
		advance(room); // auflösen ohne Antworten
		expect(room.phase).toBe('reveal');
		expect(a.streak).toBe(0);
		advance(room);
		advance(room);
		advance(room);
		advance(room);
		expect(room.phase).toBe('podium');
		expect(room.say?.text).toContain('Lina');
		expect(roomView(room, { host: true, player: null }).awards[0]).toMatchObject({
			title: 'Blitzmerker',
			name: 'Lina'
		});
		// Nur das Tablet hört den Moderator
		expect(roomView(room, { host: false, player: b }).say).toBeNull();
		advance(room);
		expect(room.phase).toBe('lobby');
	});

	it('Schätzen und Wer-von-uns werten richtig', () => {
		const room = openRoom('fam', 'dev');
		const a = join(room, 'Lina');
		const b = join(room, 'Ben');
		startGame(room, 'schaetzen', 3, 'alle', () => 0.1);
		advance(room);
		const round = room.rounds[0];
		if (round.kind !== 'schaetzen') throw new Error('schaetzen erwartet');
		expect(submitAnswer(room, a, 'viel')).toBe('Bitte eine Zahl eingeben.');
		submitAnswer(room, a, String(round.q.answer));
		submitAnswer(room, b, round.q.answer * 3);
		expect(a.score).toBe(1500);
		expect(b.score).toBe(600);

		startGame(room, 'wer', 3, 'alle', () => 0.1);
		advance(room);
		expect(a.score).toBe(0);
		expect(submitAnswer(room, a, 'niemand')).toBe('Bitte jemanden auswählen.');
		submitAnswer(room, a, b.id);
		submitAnswer(room, b, b.id);
		expect(b.score).toBe(700);
		expect(a.score).toBe(500);
		const v = roomView(room, { host: true, player: null });
		expect(v.reveal).toMatchObject({ kind: 'wer', top: ['Ben'] });
	});

	it('startet nicht ohne Mitspieler, Wer-von-uns braucht zwei', () => {
		const room = openRoom('fam', 'dev');
		expect(startGame(room, 'quiz', 5, 'alle')).toMatch(/QR-Code/);
		join(room, 'Lina');
		expect(startGame(room, 'wer', 5, 'alle')).toMatch(/zwei/);
		expect(startGame(room, 'kritzeln', 5, 'alle')).toMatch(/zwei/);
		expect(startGame(room, 'quiz', 99, 'kinder')).toBeNull();
		expect(room.rounds).toHaveLength(5);
		expect(room.rounds.every((r) => r.kind === 'quiz' && r.q.kids)).toBe(true);
	});

	it('Frist: nach Ablauf wird von selbst aufgelöst und weitergeschaltet', () => {
		vi.useFakeTimers();
		const room = openRoom('fam', 'dev');
		join(room, 'Lina');
		startGame(room, 'quiz', 3, 'alle');
		vi.advanceTimersByTime(4_100);
		expect(room.phase).toBe('question');
		vi.advanceTimersByTime(21_000);
		expect(room.phase).toBe('reveal');
		vi.advanceTimersByTime(12_500);
		expect(room.phase).toBe('intro');
		expect(room.round).toBe(1);
	});

	it('wer geht, zählt beim Warten auf alle nicht mehr mit', () => {
		const room = openRoom('fam', 'dev');
		const a = join(room, 'Lina');
		const b = join(room, 'Ben');
		startGame(room, 'quiz', 3, 'alle');
		advance(room);
		submitAnswer(room, a, 0);
		leaveRoom(room, b.id);
		expect(room.phase).toBe('reveal');
		expect(submitAnswer(room, a, 1)).toBe('Gerade gibt es nichts zu antworten.');
	});

	it('Quiz-Serie bringt Bonus und eine Feuer-Meldung', () => {
		const room = openRoom('fam', 'dev');
		const a = join(room, 'Lina');
		startGame(room, 'quiz', 3, 'alle', () => 0.3);
		const scores: number[] = [];
		for (let i = 0; i < 3; i++) {
			advance(room);
			const round = room.rounds[room.round];
			if (round.kind !== 'quiz') throw new Error('quiz erwartet');
			const before = a.score;
			submitAnswer(room, a, round.q.answer);
			scores.push(a.score - before);
			if (i < 2) advance(room);
		}
		expect(a.streak).toBe(3);
		// zweite und dritte richtige Antwort: +100 und +200 Bonus
		expect(scores[1]).toBeGreaterThan(1000 - 1);
		expect(scores[2]).toBeGreaterThan(1100 - 1);
		expect(room.say?.text).toMatch(/on fire|Richtig|Stimmt|Genau/);
	});

	it('Kritzel-Duell: malen, raten, knapp daneben, Punkte für beide', () => {
		const room = openRoom('fam', 'dev');
		const a = join(room, 'Lina');
		const b = join(room, 'Ben');
		const c = join(room, 'Mia');
		expect(startGame(room, 'kritzeln', 3, 'alle', () => 0)).toBeNull();
		const round = room.rounds[0];
		if (round.kind !== 'kritzeln') throw new Error('kritzeln erwartet');
		expect(round.drawer).toBe(a.id);
		expect(room.say?.text).toContain('Lina');
		// Das Wort sieht nur, wer malt
		expect(roomView(room, { host: false, player: a }).me?.word).toBe(round.q.q);
		expect(roomView(room, { host: false, player: b }).me?.word).toBeNull();
		expect(JSON.stringify(roomView(room, { host: true, player: null }))).not.toContain(
			`"${round.q.q}"`
		);
		expect(draw(room, a, { op: 'line', id: 1, c: 0, w: 0, p: [1, 2] })).toMatch(/nicht gemalt/);
		advance(room);
		expect(draw(room, b, { op: 'line', id: 1, c: 0, w: 0, p: [1, 2] })).toMatch(/nicht dran/);
		expect(draw(room, a, { op: 'line', id: 1, c: 0, w: 0, p: [1] })).toMatch(/Ungültig/);
		expect(draw(room, a, { op: 'line', id: 1, c: 2, w: 1, p: [10, 20, 30, 40] })).toBeNull();
		expect(draw(room, a, { op: 'line', id: 1, c: 2, w: 1, p: [50, 2000] })).toBeNull();
		expect(room.drawing).toEqual([{ id: 1, c: 2, w: 1, p: [10, 20, 30, 40, 50, 1000] }]);
		expect(draw(room, a, { op: 'line', id: 2, c: 99, w: 0, p: [5, 5] })).toBeNull();
		expect(room.drawing[1].c).toBe(0);
		expect(draw(room, a, { op: 'undo' })).toBeNull();
		expect(room.drawing).toHaveLength(1);
		expect(roomView(room, { host: true, player: null }).drawing).toHaveLength(1);
		expect(roomView(room, { host: false, player: b }).drawing).toBeNull();
		expect(draw(room, a, { op: 'pinsel' })).toMatch(/Unbekannt/);

		expect(submitGuess(room, a, round.q.q)).toEqual({ error: 'Du malst doch – nicht verraten!' });
		expect(submitGuess(room, b, 'Quatschwort')).toEqual({ result: 'falsch' });
		expect(submitAnswer(room, b, 1)).toMatch(/Kritzel/);
		const near = round.q.q.slice(0, -1) + (round.q.q.endsWith('x') ? 'y' : 'x');
		const nearResult = submitGuess(room, b, near);
		expect(['knapp', 'falsch']).toContain('result' in nearResult ? nearResult.result : '');
		expect(room.feed[0]).toMatchObject({ name: 'Ben', text: 'Quatschwort' });
		expect(submitGuess(room, b, `ein ${round.q.q}!`)).toEqual({ result: 'richtig' });
		expect(submitGuess(room, b, round.q.q)).toEqual({ error: 'Du hast es schon erraten!' });
		expect(room.phase).toBe('question');
		expect(submitGuess(room, c, round.q.q.toLowerCase())).toEqual({ result: 'richtig' });
		expect(room.phase).toBe('reveal');
		expect(b.score).toBeGreaterThan(900);
		expect(c.score).toBeGreaterThan(300);
		expect(a.score).toBe(500);
		const shown = roomView(room, { host: true, player: null });
		expect(shown.reveal).toMatchObject({ kind: 'kritzeln', word: round.q.q, drawerPoints: 500 });
		expect(submitGuess(room, c, 'x')).toEqual({ error: 'Gerade wird nicht geraten.' });
		// Nächste Runde malt die nächste Person
		advance(room);
		const second = room.rounds[1];
		if (second.kind !== 'kritzeln') throw new Error('kritzeln erwartet');
		expect(second.drawer).toBe(b.id);
		expect(room.drawing).toEqual([]);
	});

	it('Kritzel-Duell: Tipps erscheinen nach und nach', () => {
		vi.useFakeTimers();
		const room = openRoom('fam', 'dev');
		const a = join(room, 'Lina');
		join(room, 'Ben');
		startGame(room, 'kritzeln', 3, 'alle', () => 0);
		advance(room);
		const hint0 = roomView(room, { host: false, player: a }).hint ?? '';
		expect(hint0.replace(/[ _]/g, '')).toBe('');
		vi.advanceTimersByTime(75_000 * 0.46);
		expect(room.hint).toBe(1);
		vi.advanceTimersByTime(75_000 * 0.25);
		expect(room.hint).toBe(2);
		vi.advanceTimersByTime(75_000 * 0.3);
		expect(room.phase).toBe('reveal');
	});

	it('Reaktionen: erlaubte Emojis, nicht zu schnell', () => {
		vi.useFakeTimers();
		const room = openRoom('fam', 'dev');
		const a = join(room, 'Lina');
		expect(react(room, a, '🍕')).toMatch(/Unbekannt/);
		expect(react(room, a, '😂')).toBeNull();
		expect(react(room, a, '🔥')).toMatch(/schnell/);
		vi.advanceTimersByTime(600);
		expect(react(room, a, '🔥')).toBeNull();
		expect(roomView(room, { host: true, player: null }).reactions.map((r) => r.emoji)).toEqual([
			'😂',
			'🔥'
		]);
		vi.advanceTimersByTime(7000);
		expect(react(room, a, '👏')).toBeNull();
		expect(room.reactions.map((r) => r.emoji)).toEqual(['👏']);
		expect(a.stats.reactions).toBe(3);
	});

	it('gibt jede Figur nur einmal aus', () => {
		expect(pickFigure('dj', [])).toBe('dj');
		expect(pickFigure('dj', ['dj'])).toBe('kapitaenin');
		expect(pickFigure('gibtsnicht', ['kapitaenin'])).toBe('professor');
		expect(pickFigure('dj', AVATARS)).toBe(AVATARS[0]);
	});
});
