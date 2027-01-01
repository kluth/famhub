import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	advance,
	closeRoom,
	joinRoom,
	leaderOf,
	leaveRoom,
	openRoom,
	playerByToken,
	resetRooms,
	roomByCode,
	roomOfDevice,
	roomView,
	startGame,
	submitAnswer,
	subscribeRoom,
	ROOM_IDLE_MS
} from './spieleabend';
import { MAX_PLAYERS } from '#lib/spieleabend.js';

afterEach(() => {
	resetRooms();
	vi.useRealTimers();
});

function join(room: ReturnType<typeof openRoom>, name: string) {
	const p = joinRoom(room, { name, avatar: '🦊' });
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
		// Unbekanntes Tier: eins aus der Liste
		expect(room.players.at(-1)?.avatar).toBe('🦊');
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
		advance(room); // auflösen ohne Antworten
		expect(room.phase).toBe('reveal');
		advance(room);
		advance(room);
		advance(room);
		expect(room.phase).toBe('podium');
		advance(room);
		expect(room.phase).toBe('lobby');
	});

	it('Schätzen und Wer-von-uns werten richtig', () => {
		const room = openRoom('fam', 'dev');
		const a = join(room, 'Lina');
		const b = join(room, 'Ben');
		startGame(room, 'schaetzen', 3, 'alle', () => 0.1);
		const round = room.rounds[0];
		if (round.kind !== 'schaetzen') throw new Error('schaetzen erwartet');
		expect(submitAnswer(room, a, 'viel')).toBe('Bitte eine Zahl eingeben.');
		submitAnswer(room, a, String(round.q.answer));
		submitAnswer(room, b, round.q.answer * 3);
		expect(a.score).toBe(1500);
		expect(b.score).toBe(600);

		startGame(room, 'wer', 3, 'alle', () => 0.1);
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
		expect(startGame(room, 'quiz', 99, 'kinder')).toBeNull();
		expect(room.rounds).toHaveLength(5);
		expect(room.rounds.every((r) => r.kind === 'quiz' && r.q.kids)).toBe(true);
	});

	it('Frist: nach Ablauf wird von selbst aufgelöst und weitergeschaltet', () => {
		vi.useFakeTimers();
		const room = openRoom('fam', 'dev');
		join(room, 'Lina');
		startGame(room, 'quiz', 3, 'alle');
		vi.advanceTimersByTime(21_000);
		expect(room.phase).toBe('reveal');
		vi.advanceTimersByTime(12_500);
		expect(room.phase).toBe('question');
		expect(room.round).toBe(1);
	});

	it('wer geht, zählt beim Warten auf alle nicht mehr mit', () => {
		const room = openRoom('fam', 'dev');
		const a = join(room, 'Lina');
		const b = join(room, 'Ben');
		startGame(room, 'quiz', 3, 'alle');
		submitAnswer(room, a, 0);
		leaveRoom(room, b.id);
		expect(room.phase).toBe('reveal');
		expect(submitAnswer(room, a, 1)).toBe('Gerade gibt es nichts zu antworten.');
	});
});
