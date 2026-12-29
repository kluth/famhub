/**
 * „Hör mir zu“ (P13): Das Kind liest eine Buchseite vor, FamHub hört zu und vergleicht mit dem
 * abfotografierten Text. Eine Lesehilfe, kein Tracker – es wird nichts gespeichert, es gibt
 * keine Noten, nur Lob und ein paar Wörter zum Üben.
 */

export const PAGE_MAX = 4000;
/** So viele Wörter schlagen wir höchstens zum Üben vor */
export const PRACTICE_MAX = 5;

export const PAGE_SYSTEM =
	'Du bekommst ein Foto einer Buchseite für Leseanfänger. Schreibe den Fließtext genau so ab, wie er dasteht – ' +
	'ohne Seitenzahlen, Kopfzeilen oder Bildunterschriften. Nichts verbessern, nichts zusammenfassen. ' +
	'Ist kein lesbarer Text zu sehen, gib einen leeren Text zurück.';

export const PAGE_SCHEMA = {
	type: 'object',
	properties: { text: { type: 'string' } },
	required: ['text'],
	additionalProperties: false
} as const;

export function parsePage(answer: unknown): string {
	const text =
		answer && typeof answer === 'object' && 'text' in answer && typeof answer.text === 'string'
			? answer.text
			: '';
	return text.replace(/\s+/g, ' ').trim().slice(0, PAGE_MAX);
}

/** `raw` wie gedruckt (mit Satzzeichen), `word` ohne, `norm` zum Vergleichen */
export type ReadWord = { raw: string; word: string; norm: string };

/** Vergleichsform: klein, ohne Satzzeichen, ä→a, ß→ss */
export function normWord(w: string): string {
	return w
		.toLowerCase()
		.replace(/ß/g, 'ss')
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^\p{L}\p{N}]/gu, '');
}

export function readingWords(text: string): ReadWord[] {
	return text
		.split(/\s+/)
		.map((raw) => ({
			raw,
			word: raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''),
			norm: normWord(raw)
		}))
		.filter((w) => w.norm);
}

/** Höchstens ein Buchstabe Unterschied (Spracherkennung verhört sich bei langen Wörtern gern) */
function nearly(a: string, b: string): boolean {
	if (Math.abs(a.length - b.length) > 1) return false;
	let i = 0;
	while (i < a.length && i < b.length && a[i] === b[i]) i++;
	return (
		a.slice(i + 1) === b.slice(i + 1) ||
		a.slice(i + 1) === b.slice(i) ||
		a.slice(i) === b.slice(i + 1)
	);
}

export function sameWord(page: string, heard: string): boolean {
	if (page === heard) return true;
	return page.length >= 5 && nearly(page, heard);
}

export type ReadingResult = {
	/** Wörter der Seite bis dahin, wo das Kind aufgehört hat */
	words: { word: string; ok: boolean }[];
	/** Danach nicht mehr vorgelesen */
	rest: number;
	correct: number;
	practice: string[];
	praise: string;
};

/** Vergleicht Gehörtes mit der Seite (längste gemeinsame Folge) */
export function compareReading(pageText: string, heardText: string, name = ''): ReadingResult {
	const page = readingWords(pageText);
	const heard = readingWords(heardText);
	const n = page.length;
	const m = heard.length;
	// dp[i][j] = gemeinsame Länge von page[i..] und heard[j..]
	const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
	for (let i = n - 1; i >= 0; i--) {
		for (let j = m - 1; j >= 0; j--) {
			dp[i][j] = sameWord(page[i].norm, heard[j].norm)
				? dp[i + 1][j + 1] + 1
				: Math.max(dp[i + 1][j], dp[i][j + 1]);
		}
	}
	const ok: boolean[] = new Array<boolean>(n).fill(false);
	for (let i = 0, j = 0; i < n && j < m;) {
		if (sameWord(page[i].norm, heard[j].norm) && dp[i][j] === dp[i + 1][j + 1] + 1) {
			ok[i] = true;
			i++;
			j++;
		} else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
		else j++;
	}
	// Bis zum letzten erkannten Wort zählt die Seite als gelesen
	const last = ok.lastIndexOf(true);
	const until = last + 1;
	const words = page.slice(0, until).map((w, i) => ({ word: w.raw, ok: ok[i] }));
	const correct = words.filter((w) => w.ok).length;
	const seen = new Set<string>();
	const practice = page
		.slice(0, until)
		.filter((_, i) => !ok[i])
		.map((w) => w.word)
		.filter((w) => {
			const k = normWord(w);
			if (seen.has(k) || k.length < 3) return false;
			seen.add(k);
			return true;
		})
		.toSorted((a, b) => b.length - a.length)
		.slice(0, PRACTICE_MAX);
	return {
		words,
		rest: n - until,
		correct,
		practice,
		praise: praiseFor(correct, words.length, practice, name)
	};
}

function praiseFor(correct: number, total: number, practice: string[], name: string): string {
	const who = name ? `, ${name}` : '';
	if (total === 0)
		return `Ich habe dich leider nicht gut verstanden${who}. Lies einfach nochmal laut vor.`;
	const share = correct / total;
	const head =
		share >= 0.95
			? `Wow, super gelesen${who}!`
			: share >= 0.75
				? `Toll gelesen${who}!`
				: `Schön, dass du vorliest${who}!`;
	if (!practice.length) return `${head} Das klang richtig flüssig.`;
	const list =
		practice.length === 1
			? `„${practice[0]}“`
			: `${practice
					.slice(0, -1)
					.map((w) => `„${w}“`)
					.join(', ')} und „${practice.at(-1)}“`;
	return `${head} Diese ${practice.length === 1 ? 'Wort üben wir' : 'Wörter üben wir'} noch: ${list}.`;
}
