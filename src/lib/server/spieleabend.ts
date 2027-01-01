/**
 * Spieleabend: Räume liegen nur im Speicher (ein Heimserver, ein Prozess). Das Tablet oder der
 * Fernseher ist Gastgeber, Handys treten per Code/QR bei – ohne Konto, mit einem Geheimnis im
 * Cookie. Nach drei Stunden ohne Aktivität verschwindet ein Raum von selbst.
 */
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import {
	ANSWER_SECONDS,
	AVATARS,
	ESTIMATES,
	MAX_PLAYERS,
	QUIZ,
	REVEAL_SECONDS,
	ROUND_CHOICES,
	WHO,
	estimatePoints,
	isRoomCode,
	parseEstimate,
	pickQuestions,
	playerName,
	quizPoints,
	roomCode,
	whoPoints,
	type EstimateQuestion,
	type GameKind,
	type Level,
	type QuizQuestion,
	type WhoPrompt
} from '#lib/spieleabend.js';

export const ROOM_IDLE_MS = 3 * 60 * 60_000;

type Player = {
	id: string;
	token: string;
	name: string;
	avatar: string;
	score: number;
	joinedAt: number;
	/** Angemeldetes Familienmitglied (App), sonst Gast */
	memberId: string | null;
};

type Round =
	| { kind: 'quiz'; q: QuizQuestion }
	| { kind: 'schaetzen'; q: EstimateQuestion }
	| { kind: 'wer'; q: WhoPrompt };

type Answer = { value: number | string; at: number };

export type Phase = 'lobby' | 'question' | 'reveal' | 'podium';

export type Room = {
	code: string;
	familyId: string;
	deviceId: string;
	createdAt: number;
	touched: number;
	players: Player[];
	phase: Phase;
	game: GameKind | null;
	level: Level;
	rounds: Round[];
	round: number;
	startedAt: number | null;
	deadline: number | null;
	answers: Record<string, Answer>;
	gained: Record<string, number>;
	/** Zuletzt gestellte Fragen, damit die nächste Partie andere bekommt */
	used: string[];
	version: number;
	timer: ReturnType<typeof setTimeout> | null;
};

const rooms = new Map<string, Room>();
const listeners = new Map<string, Set<() => void>>();

function touch(room: Room) {
	room.touched = Date.now();
	room.version++;
	for (const fn of [...(listeners.get(room.code) ?? [])]) {
		try {
			fn();
		} catch (e) {
			console.error('Spieleabend-Listener fehlgeschlagen', e);
		}
	}
}

export function subscribeRoom(code: string, fn: () => void): () => void {
	let set = listeners.get(code);
	if (!set) {
		set = new Set();
		listeners.set(code, set);
	}
	set.add(fn);
	return () => {
		set.delete(fn);
		if (!set.size) listeners.delete(code);
	};
}

function sweep(now = Date.now()) {
	for (const room of [...rooms.values()]) {
		if (now - room.touched > ROOM_IDLE_MS) closeRoom(room.code);
	}
}

/** Raum des Geräts öffnen – oder den laufenden zurückgeben (Neu laden verliert nichts) */
export function openRoom(familyId: string, deviceId: string): Room {
	sweep();
	const existing = roomOfDevice(deviceId);
	if (existing) return existing;
	let code = roomCode(() => randomInt(0, 1_000_000) / 1_000_000);
	while (rooms.has(code)) code = roomCode(() => randomInt(0, 1_000_000) / 1_000_000);
	const now = Date.now();
	const room: Room = {
		code,
		familyId,
		deviceId,
		createdAt: now,
		touched: now,
		players: [],
		phase: 'lobby',
		game: null,
		level: 'alle',
		rounds: [],
		round: 0,
		startedAt: null,
		deadline: null,
		answers: {},
		gained: {},
		used: [],
		version: 0,
		timer: null
	};
	rooms.set(code, room);
	return room;
}

export function roomByCode(code: string): Room | null {
	if (!isRoomCode(code)) return null;
	const room = rooms.get(code) ?? null;
	if (room && Date.now() - room.touched > ROOM_IDLE_MS) {
		closeRoom(code);
		return null;
	}
	return room;
}

export function roomOfDevice(deviceId: string): Room | null {
	for (const room of rooms.values()) if (room.deviceId === deviceId) return roomByCode(room.code);
	return null;
}

export function roomsOfFamily(familyId: string): Room[] {
	return [...rooms.values()].filter(
		(r) => r.familyId === familyId && Date.now() - r.touched <= ROOM_IDLE_MS
	);
}

export function closeRoom(code: string) {
	const room = rooms.get(code);
	if (!room) return;
	if (room.timer) clearTimeout(room.timer);
	rooms.delete(code);
	// Zuhörer erfahren es über den fehlenden Raum
	for (const fn of [...(listeners.get(code) ?? [])]) fn();
}

/** Für Tests: alles vergessen */
export function resetRooms() {
	for (const code of [...rooms.keys()]) closeRoom(code);
}

export function playerByToken(room: Room, token: string | undefined): Player | null {
	if (!token) return null;
	return room.players.find((p) => p.token === token) ?? null;
}

export function joinRoom(
	room: Room,
	input: { name: string; avatar: string; memberId?: string | null }
): Player | string {
	if (room.players.length >= MAX_PLAYERS)
		return `Es spielen schon ${MAX_PLAYERS} mit – mehr passen nicht.`;
	const player: Player = {
		id: randomUUID(),
		token: randomBytes(24).toString('base64url'),
		name: playerName(
			input.name,
			room.players.map((p) => p.name)
		),
		avatar: AVATARS.includes(input.avatar)
			? input.avatar
			: AVATARS[room.players.length % AVATARS.length],
		score: 0,
		joinedAt: Date.now(),
		memberId: input.memberId ?? null
	};
	room.players.push(player);
	touch(room);
	return player;
}

export function leaveRoom(room: Room, playerId: string) {
	room.players = room.players.filter((p) => p.id !== playerId);
	delete room.answers[playerId];
	touch(room);
	maybeAllAnswered(room);
}

/** Spielleitung am Handy: wer zuerst beigetreten ist (für Fernseher ohne Touch) */
export function leaderOf(room: Room): Player | null {
	return room.players[0] ?? null;
}

function schedule(room: Room, ms: number, fn: () => void) {
	if (room.timer) clearTimeout(room.timer);
	room.timer = setTimeout(() => {
		room.timer = null;
		if (rooms.get(room.code) === room) fn();
	}, ms);
	room.timer.unref?.();
}

export function startGame(
	room: Room,
	kind: GameKind,
	count: number,
	level: Level,
	random: () => number = Math.random
): string | null {
	if (!room.players.length) return 'Erst muss jemand mitspielen – QR-Code scannen!';
	if (kind === 'wer' && room.players.length < 2)
		return '„Wer von uns?“ braucht mindestens zwei Mitspieler.';
	const n = (ROUND_CHOICES as readonly number[]).includes(count) ? count : 5;
	const options = { level, used: room.used };
	room.rounds =
		kind === 'quiz'
			? pickQuestions(QUIZ, n, random, options).map((q) => ({ kind, q }))
			: kind === 'schaetzen'
				? pickQuestions(ESTIMATES, n, random, options).map((q) => ({ kind, q }))
				: pickQuestions(WHO, n, random, options).map((q) => ({ kind, q }));
	room.used = [...room.used, ...room.rounds.map((r) => r.q.q)].slice(-120);
	room.game = kind;
	room.level = level;
	for (const p of room.players) p.score = 0;
	room.round = 0;
	beginQuestion(room);
	return null;
}

function beginQuestion(room: Room) {
	const kind = room.rounds[room.round].kind;
	const now = Date.now();
	room.phase = 'question';
	room.answers = {};
	room.gained = {};
	room.startedAt = now;
	room.deadline = now + ANSWER_SECONDS[kind] * 1000;
	schedule(room, ANSWER_SECONDS[kind] * 1000 + 150, () => reveal(room));
	touch(room);
}

function reveal(room: Room) {
	if (room.phase !== 'question') return;
	const round = room.rounds[room.round];
	const entries = Object.entries(room.answers);
	let gained: Record<string, number> = {};
	if (round.kind === 'quiz') {
		const total = (room.deadline ?? 0) - (room.startedAt ?? 0);
		for (const [id, a] of entries) {
			gained[id] = quizPoints(a.value === round.q.answer, (room.deadline ?? 0) - a.at, total);
		}
	} else if (round.kind === 'schaetzen') {
		gained = estimatePoints(
			entries.map(([playerId, a]) => ({ playerId, value: Number(a.value) })),
			round.q.answer
		);
	} else {
		gained = whoPoints(
			entries.map(([playerId, a]) => ({ playerId, target: String(a.value) }))
		).points;
	}
	for (const p of room.players) p.score += gained[p.id] ?? 0;
	room.gained = gained;
	room.phase = 'reveal';
	room.deadline = Date.now() + REVEAL_SECONDS * 1000;
	schedule(room, REVEAL_SECONDS * 1000, () => advance(room));
	touch(room);
}

function maybeAllAnswered(room: Room) {
	if (
		room.phase === 'question' &&
		room.players.length > 0 &&
		room.players.every((p) => room.answers[p.id])
	) {
		reveal(room);
	}
}

export function submitAnswer(room: Room, player: Player, raw: unknown): string | null {
	if (room.phase !== 'question') return 'Gerade gibt es nichts zu antworten.';
	if (room.answers[player.id]) return 'Du hast schon geantwortet.';
	const round = room.rounds[room.round];
	let value: number | string;
	if (round.kind === 'quiz') {
		if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > 3) {
			return 'Ungültige Antwort.';
		}
		value = raw;
	} else if (round.kind === 'schaetzen') {
		const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? parseEstimate(raw) : null;
		if (n === null || !Number.isFinite(n)) return 'Bitte eine Zahl eingeben.';
		value = n;
	} else {
		if (typeof raw !== 'string' || !room.players.some((p) => p.id === raw)) {
			return 'Bitte jemanden auswählen.';
		}
		value = raw;
	}
	room.answers[player.id] = { value, at: Date.now() };
	touch(room);
	maybeAllAnswered(room);
	return null;
}

/** Weiter: Frage auflösen, nächste Frage, Siegerehrung, zurück zur Auswahl */
export function advance(room: Room) {
	if (room.phase === 'question') return reveal(room);
	if (room.phase === 'reveal') {
		if (room.round + 1 < room.rounds.length) {
			room.round++;
			return beginQuestion(room);
		}
		if (room.timer) clearTimeout(room.timer);
		room.timer = null;
		room.phase = 'podium';
		room.deadline = null;
		return touch(room);
	}
	if (room.phase === 'podium') {
		room.phase = 'lobby';
		room.game = null;
		room.rounds = [];
		room.deadline = null;
		return touch(room);
	}
}

export function kickPlayer(room: Room, playerId: string) {
	leaveRoom(room, playerId);
}

export type QuestionView =
	| { kind: 'quiz'; text: string; options: string[] }
	| { kind: 'schaetzen'; text: string; unit: string }
	| { kind: 'wer'; text: string };

export type RevealView =
	| { kind: 'quiz'; answer: number; counts: number[] }
	| {
			kind: 'schaetzen';
			answer: number;
			guesses: { name: string; value: number; points: number }[];
	  }
	| {
			kind: 'wer';
			votes: { id: string; name: string; avatar: string; votes: number }[];
			top: string[];
	  };

/** Was Tablet und Handys sehen – ohne Geheimnisse und ohne Lösung, solange gefragt wird */
export function roomView(room: Room, viewer: { host: boolean; player: Player | null }) {
	const round = room.rounds[room.round] ?? null;
	const leader = leaderOf(room);
	const names = Object.fromEntries(room.players.map((p) => [p.id, p.name]));
	const question: QuestionView | null = round
		? round.kind === 'quiz'
			? { kind: round.kind, text: round.q.q, options: round.q.options }
			: round.kind === 'schaetzen'
				? { kind: round.kind, text: round.q.q, unit: round.q.unit }
				: { kind: round.kind, text: round.q.q }
		: null;
	let reveal: RevealView | null = null;
	if (round && (room.phase === 'reveal' || room.phase === 'podium')) {
		const entries = Object.entries(room.answers);
		if (round.kind === 'quiz') {
			reveal = {
				kind: round.kind,
				answer: round.q.answer,
				counts: [0, 1, 2, 3].map((i) => entries.filter(([, a]) => a.value === i).length)
			};
		} else if (round.kind === 'schaetzen') {
			reveal = {
				kind: round.kind,
				answer: round.q.answer,
				guesses: entries
					.map(([id, a]) => ({
						name: names[id] ?? '?',
						value: Number(a.value),
						points: room.gained[id] ?? 0
					}))
					.sort((a, b) => Math.abs(a.value - round.q.answer) - Math.abs(b.value - round.q.answer))
			};
		} else {
			const { counts, top } = whoPoints(
				entries.map(([playerId, a]) => ({ playerId, target: String(a.value) }))
			);
			reveal = {
				kind: round.kind,
				votes: room.players
					.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, votes: counts[p.id] ?? 0 }))
					.sort((a, b) => b.votes - a.votes),
				top: top.map((id) => names[id] ?? '?')
			};
		}
	}
	const me = viewer.player;
	return {
		code: room.code,
		phase: room.phase,
		game: room.game,
		level: room.level,
		round: room.round + 1,
		rounds: room.rounds.length,
		deadline: room.deadline,
		serverNow: Date.now(),
		question: room.phase === 'lobby' ? null : question,
		reveal,
		players: room.players.map((p) => ({
			id: p.id,
			name: p.name,
			avatar: p.avatar,
			score: p.score,
			answered: !!room.answers[p.id],
			gained: room.gained[p.id] ?? 0,
			leader: p.id === leader?.id
		})),
		host: viewer.host,
		me: me
			? {
					id: me.id,
					name: me.name,
					avatar: me.avatar,
					score: me.score,
					leader: me.id === leader?.id,
					answer: room.answers[me.id]?.value ?? null,
					gained: room.gained[me.id] ?? 0
				}
			: null
	};
}

export type RoomView = ReturnType<typeof roomView>;
