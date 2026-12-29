/**
 * Lern-Übungen (P13): Einmaleins-Runden, Diktat und Lernwörter am Tablet.
 * Ohne Bewertung über die Zeit – nur, was beim nächsten Mal nochmal drankommt.
 */

export const PRACTICE_KINDS = { words: 'Lernwörter', times: 'Einmaleins' } as const;
export type PracticeKind = keyof typeof PRACTICE_KINDS;
export const PRACTICE_MODES = {
	times: 'Einmaleins',
	diktat: 'Diktat',
	words: 'Lernwörter abfragen'
} as const;
export type PracticeMode = keyof typeof PRACTICE_MODES;

export const WORDS_MAX = 40;
export const WORD_MAX = 40;
export const ROUND = 10;
export const TRICKY_MAX = 20;

export function isPracticeKind(v: string): v is PracticeKind {
	return Object.hasOwn(PRACTICE_KINDS, v);
}
export function isPracticeMode(v: string): v is PracticeMode {
	return Object.hasOwn(PRACTICE_MODES, v);
}
/** Welche Art von Liste ein Modus braucht */
export function kindFor(mode: PracticeMode): PracticeKind {
	return mode === 'times' ? 'times' : 'words';
}

/** Wörter aus Textfeld: Zeilen, Kommas oder Semikolons; ohne Doppelte (Groß/klein zählt) */
export function parseWords(text: string): string[] {
	const out: string[] = [];
	for (const raw of text.split(/[\n,;]/)) {
		const w = raw.trim().replace(/\s+/g, ' ').slice(0, WORD_MAX);
		if (w && !out.includes(w)) out.push(w);
		if (out.length >= WORDS_MAX) break;
	}
	return out;
}

/** Einmaleins-Reihen 1–10, sortiert und ohne Doppelte */
export function parseRows(values: readonly string[]): number[] {
	const rows = values.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 10);
	return [...new Set(rows)].toSorted((a, b) => a - b);
}

export type Task = { q: string; a: string; say: string };

/** „7 × 8“ → Aufgabe */
export function timesTask(a: number, b: number): Task {
	return { q: `${a} × ${b}`, a: String(a * b), say: `Was ist ${a} mal ${b}?` };
}

function keyOf(t: Task) {
	return t.q;
}

/**
 * Eine Einmaleins-Runde: erst, was beim letzten Mal schwierig war, dann zufällig aus den Reihen –
 * ohne Doppelte. `rnd` liefert Zahlen in [0, 1).
 */
export function timesRound(
	rows: readonly number[],
	tricky: readonly string[],
	rnd: () => number = Math.random,
	count = ROUND
): Task[] {
	const pick = rows.length ? rows : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
	const out: Task[] = [];
	for (const t of tricky) {
		const m = /^(\d+) × (\d+)$/.exec(t);
		if (m && out.length < count) out.push(timesTask(Number(m[1]), Number(m[2])));
	}
	const pool: Task[] = [];
	for (const a of pick) for (let b = 1; b <= 10; b++) pool.push(timesTask(a, b));
	const rest = pool.filter((t) => !out.some((o) => keyOf(o) === keyOf(t)));
	while (out.length < count && rest.length) {
		const i = Math.min(rest.length - 1, Math.floor(rnd() * rest.length));
		out.push(...rest.splice(i, 1));
	}
	return out;
}

/** Lernwörter/Diktat: schwierige zuerst, dann die übrigen in gemischter Reihenfolge */
export function wordsRound(
	words: readonly string[],
	tricky: readonly string[],
	rnd: () => number = Math.random
): Task[] {
	const first = tricky.filter((w) => words.includes(w));
	const rest = words.filter((w) => !first.includes(w));
	for (let i = rest.length - 1; i > 0; i--) {
		const j = Math.min(i, Math.floor(rnd() * (i + 1)));
		[rest[i], rest[j]] = [rest[j], rest[i]];
	}
	return [...first, ...rest].map((w) => ({ q: w, a: w, say: `Schreib: ${w}.` }));
}

const ONES: Record<string, number> = {
	null: 0,
	ein: 1,
	eins: 1,
	eine: 1,
	zwei: 2,
	zwo: 2,
	drei: 3,
	vier: 4,
	fuenf: 5,
	sechs: 6,
	sieben: 7,
	acht: 8,
	neun: 9
};
const TEENS: Record<string, number> = {
	zehn: 10,
	elf: 11,
	zwoelf: 12,
	dreizehn: 13,
	vierzehn: 14,
	fuenfzehn: 15,
	sechzehn: 16,
	siebzehn: 17,
	achtzehn: 18,
	neunzehn: 19
};
const TENS: Record<string, number> = {
	zwanzig: 20,
	dreissig: 30,
	vierzig: 40,
	fuenfzig: 50,
	sechzig: 60,
	siebzig: 70,
	achtzig: 80,
	neunzig: 90
};

/** Zahl 0–100 aus Ziffern oder (gefaltetem) Zahlwort: „sechsundfuenfzig“ → 56 */
export function germanNumber(word: string): number | null {
	const w = word.trim().toLowerCase();
	if (/^\d{1,3}$/.test(w)) return Number(w);
	if (w === 'hundert' || w === 'einhundert') return 100;
	if (w in ONES) return ONES[w];
	if (w in TEENS) return TEENS[w];
	if (w in TENS) return TENS[w];
	const m = /^([a-z]+?)und([a-z]+)$/.exec(w);
	if (m && m[1] in ONES && m[2] in TENS && ONES[m[1]] > 0) return ONES[m[1]] + TENS[m[2]];
	return null;
}

/** Gesprochene Antwort: „56“, „die Antwort ist sechsundfünfzig“, „das sind 56“ */
export function spokenAnswer(folded: string): number | null {
	const s = folded
		.trim()
		.replace(/^(ich glaube |ich denke |also |ehm |aeh |aehm |hmm )+/, '')
		.replace(/^(die antwort ist|das ist|das sind|ist|sind|gleich|macht|ergibt) /, '');
	const parts = s.split(' ');
	if (parts.length === 1) return germanNumber(parts[0]);
	// „sechs und fuenfzig“ getrennt erkannt
	if (parts.length === 3 && parts[1] === 'und') return germanNumber(parts.join(''));
	return null;
}

export type Round = { tasks: Task[]; index: number; wrong: string[]; right: number; retry: number };

/** Antwort werten. Falsch: am Ende nochmal (einmal) und als „schwierig“ merken. */
export function answerRound(round: Round, correct: boolean): Round {
	const task = round.tasks[round.index];
	if (!task) return round;
	const wrong = !correct && !round.wrong.includes(task.q) ? [...round.wrong, task.q] : round.wrong;
	// Falsche Aufgaben kommen am Ende genau einmal wieder
	const again = !correct && round.tasks.filter((t) => t.q === task.q).length < 2;
	return {
		tasks: again ? [...round.tasks, task] : round.tasks,
		index: round.index + 1,
		wrong,
		right: round.right + (correct ? 1 : 0),
		retry: round.retry + (again ? 1 : 0)
	};
}

export function roundDone(round: Round) {
	return round.index >= round.tasks.length;
}

/** Was „schwierig“ bleibt: diesmal falsch, plus alte, die nicht drankamen */
export function nextTricky(old: readonly string[], round: Round): string[] {
	const asked = new Set(round.tasks.map((t) => t.q));
	const kept = old.filter((t) => !asked.has(t));
	return [...new Set([...round.wrong, ...kept])].slice(0, TRICKY_MAX);
}

/** Abschluss einer Runde, freundlich und ohne Druck */
export function roundSpeech(round: Round, mode: PracticeMode): string {
	const total = round.tasks.length - round.retry;
	if (mode === 'diktat') {
		return `Fertig – das waren ${total} Wörter. Vergleich jetzt mit der Liste oder halt das Blatt in die Kamera.`;
	}
	const first = round.wrong.length;
	const head =
		first === 0
			? `Super! Alle ${total} richtig.`
			: `Geschafft! ${total - first} von ${total} gleich richtig.`;
	const tail = first
		? ` Nächstes Mal kommen nochmal dran: ${round.wrong.slice(0, 4).join(', ')}${first > 4 ? ' und mehr' : ''}.`
		: '';
	return head + tail;
}

/** Ansage einer Aufgabe; beim zweiten Versuch mit Hinweis */
export function taskSpeech(round: Round, mode: PracticeMode): string {
	const task = round.tasks[round.index];
	if (!task) return roundSpeech(round, mode);
	const again = round.tasks.slice(0, round.index).some((t) => t.q === task.q);
	if (mode === 'words') return `${again ? 'Nochmal: ' : ''}Schau dir das Wort an: ${task.q}.`;
	return `${again ? 'Nochmal: ' : ''}${task.say}`;
}

/** Rückmeldung auf eine Einmaleins-Antwort, dann die nächste Aufgabe */
export function feedback(task: Task, given: number | null): { correct: boolean; say: string } {
	if (given === null) return { correct: false, say: `Kein Problem. ${task.q} ist ${task.a}.` };
	if (String(given) === task.a) return { correct: true, say: 'Richtig!' };
	return { correct: false, say: `Fast. ${task.q} ist ${task.a}.` };
}

export type SheetItem = { word: string; written: string; ok: boolean; hint: string };

export const SHEET_SYSTEM = `Du prüfst am Familien-Tablet ein Diktat oder Lernwörter-Blatt eines Grundschulkindes auf einem Foto.
- Du bekommst die richtigen Wörter. Finde jedes auf dem Blatt (Reihenfolge kann abweichen).
- written: wie das Kind es geschrieben hat, so gut es lesbar ist; leer, wenn es fehlt.
- ok: true nur, wenn es genau richtig ist (Groß/klein zählt, ß, Umlaute, Doppelbuchstaben).
- hint: bei Fehlern ein kurzer, freundlicher Hinweis auf die Stelle („Achte auf das Dehnungs-h“, „Nomen schreibt man groß“) – höchstens 80 Zeichen, nichts Abwertendes. Bei richtigen leer.
- Ist das Foto unleserlich oder kein Blatt mit Wörtern, gib items leer zurück.`;

export const SHEET_SCHEMA = {
	type: 'object',
	properties: {
		items: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					word: { type: 'string' },
					written: { type: 'string' },
					ok: { type: 'boolean' },
					hint: { type: 'string' }
				},
				required: ['word', 'written', 'ok', 'hint'],
				additionalProperties: false
			}
		}
	},
	required: ['items'],
	additionalProperties: false
} as const;

/** KI-Antwort prüfen: nur Wörter der Liste, je einmal, Texte gekürzt */
export function parseSheet(answer: unknown, words: readonly string[]): SheetItem[] {
	const items = (answer as { items?: unknown } | null)?.items;
	if (!Array.isArray(items)) return [];
	const out: SheetItem[] = [];
	for (const it of items as Record<string, unknown>[]) {
		const word = typeof it?.word === 'string' ? it.word.trim() : '';
		if (!words.includes(word) || out.some((o) => o.word === word)) continue;
		const written = typeof it.written === 'string' ? it.written.trim().slice(0, 60) : '';
		const ok = it.ok === true && written === word;
		const hint = ok ? '' : typeof it.hint === 'string' ? it.hint.trim().slice(0, 80) : '';
		out.push({ word, written, ok, hint });
	}
	return out;
}

/** „8 von 10 richtig. Schau nochmal: Fahrrad, Straße.“ */
export function sheetSpeech(items: SheetItem[]): string {
	if (!items.length)
		return 'Das Blatt konnte ich nicht lesen. Halt es bitte gerade und näher an die Kamera.';
	const wrong = items.filter((i) => !i.ok);
	if (!wrong.length) {
		return items.length === 1
			? 'Das Wort ist richtig – super!'
			: `Alle ${items.length} Wörter richtig – super!`;
	}
	return `${items.length - wrong.length} von ${items.length} richtig. Schau nochmal: ${wrong
		.slice(0, 5)
		.map((i) => i.word)
		.join(', ')}.`;
}

export const WORDLIST_SYSTEM = `Du liest am Familien-Tablet eine Lernwörter-Liste oder einen Wochenplan eines Grundschulkindes von einem Foto ab.
- Gib nur die Lern- oder Diktatwörter zurück, genau so geschrieben wie auf dem Blatt (Groß/klein, ß, Umlaute).
- Keine Überschriften, Datumsangaben, Nummern oder Anweisungen („Schreibe ab“).
- Ist nichts Lesbares zu sehen, gib words leer zurück.`;

export const WORDLIST_SCHEMA = {
	type: 'object',
	properties: { words: { type: 'array', items: { type: 'string' } } },
	required: ['words'],
	additionalProperties: false
} as const;

/** Abgelesene Wörter: nur Text, ohne Doppelte, gekürzt wie beim Eintippen */
export function parseWordList(answer: unknown): string[] {
	const words = (answer as { words?: unknown } | null)?.words;
	if (!Array.isArray(words)) return [];
	return parseWords(
		words
			.filter((w): w is string => typeof w === 'string')
			.map((w) => w.replace(/[\n,;]/g, ' '))
			.join('\n')
	);
}
