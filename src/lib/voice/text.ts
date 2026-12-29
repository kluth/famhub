/**
 * Textwerkzeuge für die Sprachsteuerung: Normalisieren, grobes Stemming und
 * unscharfer Vergleich. Gesprochenes kommt von Whisper mit Satzzeichen,
 * Groß-/Kleinschreibung und gelegentlichen Hörfehlern.
 */

/** Kleinschreibung, Umlaute ausgeschrieben, nur Buchstaben/Ziffern. */
export function fold(word: string): string {
	return word
		.toLocaleLowerCase('de-DE')
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]/g, '');
}

export type Token = {
	/** So wie gesprochen (für Einkaufsartikel) */
	raw: string;
	/** Gefaltet für Vergleiche */
	norm: string;
	/** Folgt ein Komma oder Semikolon? (trennt Aufzählungen) */
	comma?: boolean;
};

/** Zerlegt einen Satz in Wörter; „gibt's“ → „gibt es“, „Zähne-Putzen“ → zwei Wörter. */
export function tokenize(text: string): Token[] {
	const normalized = text.replace(/[’`´]/g, "'").replace(/(\p{L})'s\b/gu, '$1 es');
	const tokens: Token[] = [];
	for (const m of normalized.matchAll(/([\p{L}\p{N}]+)([^\p{L}\p{N}]*)/gu)) {
		const norm = fold(m[1]);
		if (!norm) continue;
		tokens.push({ raw: m[1], norm, ...(/[,;]/.test(m[2]) ? { comma: true } : {}) });
	}
	return tokens;
}

export function levenshtein(a: string, b: string): number {
	if (a === b) return 0;
	if (!a.length) return b.length;
	if (!b.length) return a.length;
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const cur = [i];
		for (let j = 1; j <= b.length; j++) {
			cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		}
		prev = cur;
	}
	return prev[b.length];
}

/** 1 = gleich, 0 = völlig verschieden */
export function similarity(a: string, b: string): number {
	const max = Math.max(a.length, b.length);
	return max === 0 ? 1 : 1 - levenshtein(a, b) / max;
}

const SEPARABLE = [
	'zurueck',
	'heraus',
	'herein',
	'raus',
	'rein',
	'auf',
	'aus',
	'ab',
	'an',
	'ein',
	'mit',
	'weg',
	'zu',
	'vor',
	'nach',
	'hin',
	'her',
	'los',
	'fest'
];
const SUFFIXES = [
	'ungen',
	'ung',
	'ern',
	'eln',
	'en',
	'em',
	'er',
	'es',
	'et',
	'st',
	't',
	'e',
	'n',
	's'
];

/**
 * Sehr grobes Stemming, damit „putzen“, „geputzt“ und „Putzen“ zusammenpassen.
 * Kein echter Stemmer – reicht für kurze Aufgabentitel.
 */
export function stem(norm: string): string {
	let w = norm;
	if (w.startsWith('ge') && w.length >= 6) {
		w = w.slice(2);
	} else {
		for (const p of SEPARABLE) {
			if (w.startsWith(`${p}ge`) && w.length >= p.length + 5) {
				w = p + w.slice(p.length + 2);
				break;
			}
		}
	}
	for (const s of SUFFIXES) {
		if (w.endsWith(s) && w.length - s.length >= 3) {
			w = w.slice(0, -s.length);
			break;
		}
	}
	return w;
}

/** Füllwörter, die beim Vergleich von Titeln nicht zählen. */
export const STOPWORDS = new Set(
	(
		'der die das den dem des ein eine einen einem einer mein meine meinen meinem meiner ' +
		'dein deine unser unsere ich du er sie es wir ihr hab habe hat haben bin ist sind war ' +
		'und oder mit von vom zu zum zur im in am an auf aus fuer bitte mal noch schon jetzt ' +
		'heute auch so ja nein nicht doch gerade eben fertig erledigt gemacht geschafft'
	).split(' ')
);

/** Wie gut passen zwei einzelne Wörter? Berücksichtigt Stamm und Hörfehler. */
export function wordMatch(a: string, b: string): number {
	if (a === b) return 1;
	const sa = stem(a);
	const sb = stem(b);
	if (sa === sb) return 0.95;
	// Zusammengesetzte Wörter: „zaehneputzen“ ↔ „zaehne putzen“ wird über die Teile abgedeckt
	return Math.max(similarity(a, b), similarity(sa, sb));
}

/**
 * Anteil der Wörter aus `title`, die im gesprochenen Text vorkommen (0…1).
 * Füllwörter im Titel zählen nicht. Wörter unter 0,78 Ähnlichkeit zählen nicht.
 */
export function titleScore(title: string, spoken: Token[]): number {
	const words = tokenize(title)
		.map((t) => t.norm)
		.filter((w) => !STOPWORDS.has(w));
	if (words.length === 0) return 0;
	const joined = spoken.map((t) => t.norm).join('');
	let hit = 0;
	for (const w of words) {
		const best = Math.max(0, ...spoken.map((t) => wordMatch(w, t.norm)));
		// „Zähneputzen“ gesprochen als „Zähne putzen“ oder umgekehrt
		if (best >= 0.78 || (w.length >= 5 && joined.includes(w))) hit++;
	}
	return hit / words.length;
}

/** Zahlwort oder Ziffer → Zahl (für „zwei Milch“ ist parseItemInput zuständig). */
const NUMBER_WORDS: Record<string, number> = {
	null: 0,
	eins: 1,
	ein: 1,
	eine: 1,
	zwei: 2,
	drei: 3,
	vier: 4,
	fuenf: 5,
	sechs: 6,
	sieben: 7,
	acht: 8,
	neun: 9,
	zehn: 10,
	elf: 11,
	zwoelf: 12
};
export function numberWord(norm: string): number | null {
	if (/^\d+$/.test(norm)) return Number(norm);
	return norm in NUMBER_WORDS ? NUMBER_WORDS[norm] : null;
}
