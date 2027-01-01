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
	INK,
	INTRO_SECONDS,
	MAX_INK_POINTS,
	MAX_PLAYERS,
	QUIZ,
	REACTIONS,
	REVEAL_SECONDS,
	ROUND_CHOICES,
	WHO,
	WORDS,
	awards,
	checkGuess,
	drawerPoints,
	emptyStats,
	estimatePoints,
	guessPoints,
	introLine,
	isRoomCode,
	parseEstimate,
	pickQuestions,
	playerName,
	podiumLine,
	quizPoints,
	ranking,
	revealLine,
	roomCode,
	streakBonus,
	whoPoints,
	wordHint,
	type Award,
	type EstimateQuestion,
	type GameKind,
	type GuessResult,
	type Level,
	type PlayerStats,
	type QuizQuestion,
	type RevealSummary,
	type WhoPrompt,
	type WordCard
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
	/** Richtige Quiz-Antworten in Folge */
	streak: number;
	stats: PlayerStats;
	lastReaction: number;
};

type Round =
	| { kind: 'quiz'; q: QuizQuestion }
	| { kind: 'schaetzen'; q: EstimateQuestion }
	| { kind: 'wer'; q: WhoPrompt }
	| { kind: 'kritzeln'; q: WordCard; drawer: string };

/** Ein Strich: Farbe (Index in INK), Dicke (0 dünn, 1 dick), Punkte x,y,x,y … (0–1000) */
export type Stroke = { id: number; c: number; w: number; p: number[] };

type Answer = { value: number | string; at: number };

export type Phase = 'lobby' | 'intro' | 'question' | 'reveal' | 'podium';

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
	/** Nebenuhren (Tipps beim Kritzeln, gebündelte Zeichen-Updates) */
	extra: ReturnType<typeof setTimeout>[];
	phaseStart: number;
	drawing: Stroke[];
	inkPoints: number;
	hint: number;
	/** Falsche Rateversuche für den Fernseher (knappe ohne Text, sonst wäre es verraten) */
	feed: { id: number; name: string; avatar: string; text: string | null }[];
	reactions: { id: number; emoji: string; avatar: string; at: number }[];
	/** Was der Moderator gerade sagt (das Tablet liest es vor) */
	say: { id: number; text: string } | null;
	awards: Award[];
	seq: number;
	lastTouch: number;
	soon: boolean;
	random: () => number;
};

const rooms = new Map<string, Room>();
const listeners = new Map<string, Set<() => void>>();

function touch(room: Room) {
	room.touched = Date.now();
	room.lastTouch = room.touched;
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
		timer: null,
		extra: [],
		phaseStart: now,
		drawing: [],
		inkPoints: 0,
		hint: 0,
		feed: [],
		reactions: [],
		say: null,
		awards: [],
		seq: 0,
		lastTouch: 0,
		soon: false,
		random: Math.random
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
	clearTimers(room);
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

/** Gewünschte Figur, wenn sie frei ist – sonst die erste freie */
export function pickFigure(wish: string, taken: string[]): string {
	if (AVATARS.includes(wish) && !taken.includes(wish)) return wish;
	return AVATARS.find((a) => !taken.includes(a)) ?? AVATARS[taken.length % AVATARS.length];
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
		avatar: pickFigure(
			input.avatar,
			room.players.map((p) => p.avatar)
		),
		score: 0,
		joinedAt: Date.now(),
		memberId: input.memberId ?? null,
		streak: 0,
		stats: emptyStats(),
		lastReaction: 0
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

function later(room: Room, ms: number, fn: () => void) {
	const t = setTimeout(() => {
		room.extra = room.extra.filter((x) => x !== t);
		if (rooms.get(room.code) === room) fn();
	}, ms);
	t.unref?.();
	room.extra.push(t);
}

function clearTimers(room: Room) {
	if (room.timer) clearTimeout(room.timer);
	room.timer = null;
	for (const t of room.extra) clearTimeout(t);
	room.extra = [];
	room.soon = false;
}

function speak(room: Room, text: string) {
	room.say = { id: ++room.seq, text };
}

/** Zeichnen schickt viele kleine Updates – höchstens etwa zehnmal pro Sekunde weitergeben */
function touchSoon(room: Room) {
	const wait = 90 - (Date.now() - room.lastTouch);
	if (wait <= 0 && !room.soon) return touch(room);
	if (room.soon) return;
	room.soon = true;
	later(room, Math.max(0, wait), () => {
		room.soon = false;
		touch(room);
	});
}

export function startGame(
	room: Room,
	kind: GameKind,
	count: number,
	level: Level,
	random: () => number = Math.random
): string | null {
	if (!room.players.length) return 'Erst muss jemand mitspielen – QR-Code scannen!';
	if ((kind === 'wer' || kind === 'kritzeln') && room.players.length < 2)
		return `„${kind === 'wer' ? 'Wer von uns?' : 'Kritzel-Duell'}“ braucht mindestens zwei Mitspieler.`;
	const n = (ROUND_CHOICES as readonly number[]).includes(count) ? count : 5;
	const options = { level, used: room.used };
	if (kind === 'kritzeln') {
		// Jede Person malt reihum, Start zufällig
		const first = Math.floor(random() * room.players.length);
		const order = room.players.map((_, i) => room.players[(first + i) % room.players.length].id);
		room.rounds = pickQuestions(WORDS, n, random, options).map((q, i) => ({
			kind,
			q,
			drawer: order[i % order.length]
		}));
	} else {
		room.rounds =
			kind === 'quiz'
				? pickQuestions(QUIZ, n, random, options).map((q) => ({ kind, q }))
				: kind === 'schaetzen'
					? pickQuestions(ESTIMATES, n, random, options).map((q) => ({ kind, q }))
					: pickQuestions(WHO, n, random, options).map((q) => ({ kind, q }));
	}
	room.used = [...room.used, ...room.rounds.map((r) => r.q.q)].slice(-160);
	room.game = kind;
	room.level = level;
	room.random = random;
	room.awards = [];
	for (const p of room.players) {
		p.score = 0;
		p.streak = 0;
		p.stats = { ...emptyStats(), reactions: p.stats.reactions };
	}
	room.round = 0;
	beginRound(room);
	return null;
}

function drawerOf(room: Room): Player | null {
	const round = room.rounds[room.round];
	if (round?.kind !== 'kritzeln') return null;
	return room.players.find((p) => p.id === round.drawer) ?? null;
}

/** Vorspann: Frage groß zeigen und vorlesen, dann erst antworten */
function beginRound(room: Room) {
	clearTimers(room);
	const round = room.rounds[room.round];
	// Wer malen sollte, ist gegangen? Dann malt jemand anderes
	if (round.kind === 'kritzeln' && !drawerOf(room) && room.players.length) {
		round.drawer = room.players[room.round % room.players.length].id;
	}
	const now = Date.now();
	room.phase = 'intro';
	room.answers = {};
	room.gained = {};
	room.drawing = [];
	room.inkPoints = 0;
	room.feed = [];
	room.hint = 0;
	room.phaseStart = now;
	room.startedAt = now;
	room.deadline = now + INTRO_SECONDS[round.kind] * 1000;
	speak(
		room,
		introLine(
			round.kind,
			room.round + 1,
			room.rounds.length,
			round.q.q,
			room.random,
			drawerOf(room)?.name ?? ''
		)
	);
	schedule(room, INTRO_SECONDS[round.kind] * 1000, () => openAnswers(room));
	touch(room);
}

function openAnswers(room: Room) {
	if (room.phase !== 'intro') return;
	const kind = room.rounds[room.round].kind;
	const now = Date.now();
	const ms = ANSWER_SECONDS[kind] * 1000;
	room.phase = 'question';
	room.phaseStart = now;
	room.startedAt = now;
	room.deadline = now + ms;
	schedule(room, ms + 150, () => reveal(room));
	if (kind === 'kritzeln') {
		for (const share of [0.45, 0.7]) {
			later(room, ms * share, () => {
				room.hint++;
				touch(room);
			});
		}
	}
	touch(room);
}

function reveal(room: Room) {
	if (room.phase !== 'question') return;
	clearTimers(room);
	const round = room.rounds[room.round];
	const entries = Object.entries(room.answers);
	const start = room.startedAt ?? 0;
	const total = (room.deadline ?? 0) - start;
	const byId = Object.fromEntries(room.players.map((p) => [p.id, p]));
	let gained: Record<string, number> = {};
	const summary: RevealSummary = {
		kind: round.kind,
		players: room.players.length,
		answered: entries.length,
		correct: []
	};
	for (const [id, a] of entries) {
		const p = byId[id];
		if (!p) continue;
		p.stats.answers++;
		p.stats.answerMs += a.at - start;
	}
	if (round.kind === 'quiz') {
		const fastest = entries
			.filter(([, a]) => a.value === round.q.answer)
			.sort((x, y) => x[1].at - y[1].at);
		summary.correct = fastest.map(([id]) => byId[id]?.name ?? '?');
		summary.fastest = fastest.length > 1 ? (byId[fastest[0][0]]?.name ?? null) : null;
		for (const p of room.players) {
			const a = room.answers[p.id];
			const right = a?.value === round.q.answer;
			p.streak = right ? p.streak + 1 : 0;
			p.stats.bestStreak = Math.max(p.stats.bestStreak, p.streak);
			if (!a) continue;
			gained[p.id] =
				quizPoints(right, (room.deadline ?? 0) - a.at, total) + (right ? streakBonus(p.streak) : 0);
			if (right) {
				const ms = a.at - start;
				p.stats.fastestMs = p.stats.fastestMs === null ? ms : Math.min(p.stats.fastestMs, ms);
			}
		}
		const hot = [...room.players].sort((x, y) => y.streak - x.streak)[0];
		summary.streak = hot ? { name: hot.name, count: hot.streak } : null;
	} else if (round.kind === 'schaetzen') {
		gained = estimatePoints(
			entries.map(([playerId, a]) => ({ playerId, value: Number(a.value) })),
			round.q.answer
		);
		const diffs = entries.map(([id, a]) => ({ id, d: Math.abs(Number(a.value) - round.q.answer) }));
		const min = Math.min(...diffs.map((d) => d.d));
		for (const d of diffs) {
			const p = byId[d.id];
			if (!p) continue;
			if (d.d === 0) p.stats.exact++;
			if (d.d === min) p.stats.closest++;
		}
		summary.exact = diffs.filter((d) => d.d === 0).map((d) => byId[d.id]?.name ?? '?');
		summary.closest = diffs.filter((d) => d.d === min).map((d) => byId[d.id]?.name ?? '?');
	} else if (round.kind === 'wer') {
		const result = whoPoints(
			entries.map(([playerId, a]) => ({ playerId, target: String(a.value) }))
		);
		gained = result.points;
		for (const [id, n] of Object.entries(result.counts)) {
			if (byId[id]) byId[id].stats.votes += n;
		}
		summary.top = result.top.map((id) => byId[id]?.name ?? '?');
	} else {
		const drawer = drawerOf(room);
		const order = entries.sort((x, y) => x[1].at - y[1].at);
		for (const [id, a] of order) {
			gained[id] = guessPoints((room.deadline ?? 0) - a.at, total);
			if (byId[id]) byId[id].stats.guessed++;
		}
		if (drawer) {
			gained[drawer.id] = drawerPoints(order.length);
			if (order.length) drawer.stats.drawn++;
			// Wer malt, hat nicht geantwortet – zählt nicht als Bedenkzeit
		}
		summary.correct = order.map(([id]) => byId[id]?.name ?? '?');
		summary.word = round.q.q;
		summary.drawer = drawer?.name ?? '';
		summary.answered = Math.max(1, entries.length + (room.drawing.length ? 1 : 0));
	}
	for (const p of room.players) p.score += gained[p.id] ?? 0;
	room.gained = gained;
	room.phase = 'reveal';
	room.phaseStart = Date.now();
	room.deadline = room.phaseStart + REVEAL_SECONDS * 1000;
	speak(room, revealLine(summary, room.random));
	schedule(room, REVEAL_SECONDS * 1000, () => advance(room));
	touch(room);
}

function waitingFor(room: Room): Player[] {
	const drawer = drawerOf(room);
	return room.players.filter((p) => p.id !== drawer?.id);
}

function maybeAllAnswered(room: Room) {
	const waiting = waitingFor(room);
	if (room.phase === 'question' && waiting.length > 0 && waiting.every((p) => room.answers[p.id])) {
		reveal(room);
	}
}

export function submitAnswer(room: Room, player: Player, raw: unknown): string | null {
	if (room.phase === 'intro') return 'Noch einen Moment – gleich geht’s los!';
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
	} else if (round.kind === 'wer') {
		if (typeof raw !== 'string' || !room.players.some((p) => p.id === raw)) {
			return 'Bitte jemanden auswählen.';
		}
		value = raw;
	} else {
		return 'Beim Kritzel-Duell wird geraten – tippe deinen Tipp ein.';
	}
	room.answers[player.id] = { value, at: Date.now() };
	touch(room);
	maybeAllAnswered(room);
	return null;
}

/** Kritzel-Duell: raten. Falsche Tipps erscheinen (lustig) am Fernseher */
export function submitGuess(
	room: Room,
	player: Player,
	raw: unknown
): { error: string } | { result: GuessResult } {
	const round = room.rounds[room.round];
	if (room.phase !== 'question' || round?.kind !== 'kritzeln') {
		return { error: 'Gerade wird nicht geraten.' };
	}
	if (round.drawer === player.id) return { error: 'Du malst doch – nicht verraten!' };
	if (room.answers[player.id]) return { error: 'Du hast es schon erraten!' };
	const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, 30) : '';
	if (!text) return { error: 'Bitte einen Tipp eintippen.' };
	const result = checkGuess(text, round.q);
	if (result === 'richtig') {
		room.answers[player.id] = { value: 'ok', at: Date.now() };
	} else {
		room.feed = [
			...room.feed,
			{
				id: ++room.seq,
				name: player.name,
				avatar: player.avatar,
				text: result === 'knapp' ? null : text
			}
		].slice(-8);
	}
	touch(room);
	maybeAllAnswered(room);
	return { result };
}

function inkPoints(raw: unknown): number[] | null {
	if (!Array.isArray(raw) || raw.length < 2 || raw.length > 400 || raw.length % 2) return null;
	const out: number[] = [];
	for (const v of raw) {
		if (typeof v !== 'number' || !Number.isFinite(v)) return null;
		out.push(Math.max(0, Math.min(1000, Math.round(v))));
	}
	return out;
}

/** Kritzel-Duell: nur wer dran ist, malt – Striche fortsetzen, rückgängig, alles löschen */
export function draw(room: Room, player: Player, body: Record<string, unknown>): string | null {
	const round = room.rounds[room.round];
	if (room.phase !== 'question' || round?.kind !== 'kritzeln') return 'Gerade wird nicht gemalt.';
	if (round.drawer !== player.id) return 'Du bist gerade nicht dran.';
	if (body.op === 'clear') {
		room.drawing = [];
		room.inkPoints = 0;
	} else if (body.op === 'undo') {
		const last = room.drawing.pop();
		room.inkPoints -= (last?.p.length ?? 0) / 2;
	} else if (body.op === 'line') {
		const p = inkPoints(body.p);
		const id = typeof body.id === 'number' && Number.isInteger(body.id) ? body.id : -1;
		const c = typeof body.c === 'number' && body.c >= 0 && body.c < INK.length ? body.c : 0;
		const w = body.w === 1 ? 1 : 0;
		if (!p || id < 0) return 'Ungültiger Strich.';
		if (room.inkPoints + p.length / 2 > MAX_INK_POINTS) return 'Das Bild ist voll – lösch etwas.';
		const last = room.drawing.at(-1);
		if (last?.id === id) last.p.push(...p);
		else room.drawing.push({ id, c: Math.floor(c), w, p });
		room.inkPoints += p.length / 2;
	} else {
		return 'Unbekannter Pinsel.';
	}
	touchSoon(room);
	return null;
}

/** Emoji vom Handy auf den Fernseher – höchstens zwei pro Sekunde je Person */
export function react(room: Room, player: Player, emoji: unknown): string | null {
	if (typeof emoji !== 'string' || !(REACTIONS as readonly string[]).includes(emoji)) {
		return 'Unbekannte Reaktion.';
	}
	const now = Date.now();
	if (now - player.lastReaction < 500) return 'Nicht so schnell!';
	player.lastReaction = now;
	player.stats.reactions++;
	room.reactions = [
		...room.reactions.filter((r) => now - r.at < 6000),
		{ id: ++room.seq, emoji, avatar: player.avatar, at: now }
	].slice(-24);
	touch(room);
	return null;
}

/** Weiter: Vorspann überspringen, auflösen, nächste Frage, Siegerehrung, zurück zur Auswahl */
export function advance(room: Room) {
	if (room.phase === 'intro') return openAnswers(room);
	if (room.phase === 'question') return reveal(room);
	if (room.phase === 'reveal') {
		if (room.round + 1 < room.rounds.length) {
			room.round++;
			return beginRound(room);
		}
		clearTimers(room);
		room.phase = 'podium';
		room.phaseStart = Date.now();
		room.deadline = null;
		room.awards = awards(room.players.map((p) => ({ name: p.name, stats: p.stats })));
		speak(
			room,
			podiumLine(
				ranking(room.players)
					.filter((p) => p.place === 1 && p.score > 0)
					.map((p) => p.name)
			)
		);
		return touch(room);
	}
	if (room.phase === 'podium') {
		clearTimers(room);
		room.phase = 'lobby';
		room.phaseStart = Date.now();
		room.game = null;
		room.rounds = [];
		room.deadline = null;
		room.say = null;
		return touch(room);
	}
}

export function kickPlayer(room: Room, playerId: string) {
	leaveRoom(room, playerId);
}

export type QuestionView =
	| { kind: 'quiz'; text: string; options: string[] }
	| { kind: 'schaetzen'; text: string; unit: string }
	| { kind: 'wer'; text: string }
	| { kind: 'kritzeln'; text: string };

export type RevealView =
	| { kind: 'quiz'; answer: number; counts: number[]; fastest: { name: string; ms: number } | null }
	| {
			kind: 'schaetzen';
			answer: number;
			guesses: { name: string; avatar: string; value: number; points: number }[];
	  }
	| {
			kind: 'wer';
			votes: { id: string; name: string; avatar: string; votes: number }[];
			top: string[];
	  }
	| {
			kind: 'kritzeln';
			word: string;
			drawer: string;
			guessed: { name: string; avatar: string; points: number }[];
			drawerPoints: number;
	  };

/** Was Tablet und Handys sehen – ohne Geheimnisse und ohne Lösung, solange gefragt wird */
export function roomView(room: Room, viewer: { host: boolean; player: Player | null }) {
	const round = room.rounds[room.round] ?? null;
	const leader = leaderOf(room);
	const drawer = drawerOf(room);
	const byId = Object.fromEntries(room.players.map((p) => [p.id, p]));
	const asking = room.phase === 'intro' || room.phase === 'question';
	const question: QuestionView | null = round
		? round.kind === 'quiz'
			? { kind: round.kind, text: round.q.q, options: round.q.options }
			: round.kind === 'schaetzen'
				? { kind: round.kind, text: round.q.q, unit: round.q.unit }
				: round.kind === 'wer'
					? { kind: round.kind, text: round.q.q }
					: { kind: round.kind, text: `${drawer?.name ?? 'Jemand'} malt – was ist das?` }
		: null;
	let reveal: RevealView | null = null;
	if (round && (room.phase === 'reveal' || room.phase === 'podium')) {
		const entries = Object.entries(room.answers);
		if (round.kind === 'quiz') {
			const first = entries
				.filter(([, a]) => a.value === round.q.answer)
				.sort((x, y) => x[1].at - y[1].at)[0];
			reveal = {
				kind: round.kind,
				answer: round.q.answer,
				counts: [0, 1, 2, 3].map((i) => entries.filter(([, a]) => a.value === i).length),
				fastest: first
					? { name: byId[first[0]]?.name ?? '?', ms: first[1].at - (room.startedAt ?? 0) }
					: null
			};
		} else if (round.kind === 'schaetzen') {
			reveal = {
				kind: round.kind,
				answer: round.q.answer,
				guesses: entries
					.map(([id, a]) => ({
						name: byId[id]?.name ?? '?',
						avatar: byId[id]?.avatar ?? '❔',
						value: Number(a.value),
						points: room.gained[id] ?? 0
					}))
					.sort((a, b) => Math.abs(a.value - round.q.answer) - Math.abs(b.value - round.q.answer))
			};
		} else if (round.kind === 'wer') {
			const { counts, top } = whoPoints(
				entries.map(([playerId, a]) => ({ playerId, target: String(a.value) }))
			);
			reveal = {
				kind: round.kind,
				votes: room.players
					.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, votes: counts[p.id] ?? 0 }))
					.sort((a, b) => b.votes - a.votes),
				top: top.map((id) => byId[id]?.name ?? '?')
			};
		} else {
			reveal = {
				kind: round.kind,
				word: round.q.q,
				drawer: drawer?.name ?? '',
				guessed: entries
					.sort((x, y) => x[1].at - y[1].at)
					.map(([id]) => ({
						name: byId[id]?.name ?? '?',
						avatar: byId[id]?.avatar ?? '❔',
						points: room.gained[id] ?? 0
					})),
				drawerPoints: drawer ? (room.gained[drawer.id] ?? 0) : 0
			};
		}
	}
	const me = viewer.player;
	const sketching = round?.kind === 'kritzeln' && room.phase !== 'lobby';
	const drawing = me && drawer?.id === me.id;
	return {
		code: room.code,
		phase: room.phase,
		game: room.game,
		level: room.level,
		round: room.round + 1,
		rounds: room.rounds.length,
		deadline: room.deadline,
		/** Länge der laufenden Phase (für die Uhr als Ring) */
		duration: room.deadline ? room.deadline - room.phaseStart : 0,
		serverNow: Date.now(),
		question: room.phase === 'lobby' ? null : question,
		reveal,
		players: room.players.map((p) => ({
			id: p.id,
			name: p.name,
			avatar: p.avatar,
			score: p.score,
			streak: p.streak,
			answered: !!room.answers[p.id],
			gained: room.gained[p.id] ?? 0,
			leader: p.id === leader?.id,
			drawer: p.id === drawer?.id
		})),
		reactions: room.reactions.map(({ id, emoji, avatar }) => ({ id, emoji, avatar })),
		say: viewer.host ? room.say : null,
		drawer:
			sketching && drawer ? { id: drawer.id, name: drawer.name, avatar: drawer.avatar } : null,
		hint: sketching && round.kind === 'kritzeln' && asking ? wordHint(round.q.q, room.hint) : null,
		drawing: sketching && (viewer.host || drawing) ? room.drawing : null,
		feed: sketching && viewer.host ? room.feed : [],
		awards: room.phase === 'podium' ? room.awards : [],
		host: viewer.host,
		me: me
			? {
					id: me.id,
					name: me.name,
					avatar: me.avatar,
					score: me.score,
					streak: me.streak,
					leader: me.id === leader?.id,
					drawer: !!drawing,
					word: drawing && round?.kind === 'kritzeln' ? round.q.q : null,
					answer: room.answers[me.id]?.value ?? null,
					gained: room.gained[me.id] ?? 0
				}
			: null
	};
}

export type RoomView = ReturnType<typeof roomView>;
