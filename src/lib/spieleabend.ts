/**
 * Spieleabend: Partyspiele auf dem Tablet oder Fernseher, die Handys sind die Controller.
 * Reine Logik ohne Server – Fragen, Punkte, Codes – damit sie sich einfach testen lässt.
 * Alle Spiele und Fragen sind eigene, familientauglich und auf Deutsch.
 */

import { FIGURE_IDS } from './party-figures';

export type GameKind = 'quiz' | 'schaetzen' | 'wer' | 'kritzeln';
export type Level = 'kinder' | 'alle';

export const GAMES: Record<GameKind, { icon: string; title: string; hint: string }> = {
	quiz: {
		icon: '❓',
		title: 'Blitz-Quiz',
		hint: 'Vier Antworten, eine stimmt – schnell sein gibt Extrapunkte.'
	},
	schaetzen: {
		icon: '🎯',
		title: 'Schätzmeister',
		hint: 'Eine Zahl schätzen – wer am nächsten dran ist, gewinnt die Runde.'
	},
	wer: {
		icon: '👉',
		title: 'Wer von uns?',
		hint: 'Alle stimmen ab, wer am ehesten … – Punkte gibt es für die Mehrheit.'
	},
	kritzeln: {
		icon: '✏️',
		title: 'Kritzel-Duell',
		hint: 'Eine Person malt am Handy, alle anderen raten – der Fernseher zeigt jeden Strich.'
	}
};
export const GAME_KINDS = Object.keys(GAMES) as GameKind[];

export function isGameKind(value: unknown): value is GameKind {
	return typeof value === 'string' && (GAME_KINDS as string[]).includes(value);
}

/** Farben und Formen der vier Antworten (auch ohne Farbsehen unterscheidbar) */
export const ANSWER_MARKS = [
	{ shape: '▲', color: 'bg-tile-pink', label: 'Dreieck' },
	{ shape: '◆', color: 'bg-tile-blue', label: 'Raute' },
	{ shape: '●', color: 'bg-tile-yellow', label: 'Kreis' },
	{ shape: '■', color: 'bg-tile-green', label: 'Quadrat' }
] as const;

/** Wählbare Figuren (siehe party-figures.ts) */
export const AVATARS = FIGURE_IDS;

export const MAX_PLAYERS = 12;
export const NAME_MAX = 16;
export const ROUND_CHOICES = [3, 5, 8] as const;
/** Sekunden zum Antworten */
export const ANSWER_SECONDS: Record<GameKind, number> = {
	quiz: 20,
	schaetzen: 30,
	wer: 25,
	kritzeln: 75
};
/** Vorspann jeder Runde: Frage vorlesen, Spannung aufbauen – erst danach zählt die Uhr */
export const INTRO_SECONDS: Record<GameKind, number> = {
	quiz: 4,
	schaetzen: 4,
	wer: 4,
	kritzeln: 5
};
/** Reaktionen, die Mitspieler vom Handy auf den Fernseher schicken können */
export const REACTIONS = ['😂', '🔥', '👏', '😱', '🤯', '🥳', '😴', '💩'] as const;
/** Farben fürs Kritzeln (Index kommt vom Handy) */
export const INK = ['#1d1a2b', '#e8455a', '#2f7de1', '#2aa35a', '#f2a413', '#8e5be8', '#ffffff'];
/** So viele Punkte darf eine Zeichnung haben (Koordinaten 0–1000) */
export const MAX_INK_POINTS = 6000;
/** So lange steht die Auflösung, bevor es von selbst weitergeht */
export const REVEAL_SECONDS = 12;

export type QuizQuestion = {
	q: string;
	options: [string, string, string, string];
	answer: number;
	kids: boolean;
};
export type EstimateQuestion = { q: string; answer: number; unit: string; kids: boolean };
export type WhoPrompt = { q: string };

export const QUIZ: QuizQuestion[] = [
	{ q: 'Wie viele Beine hat eine Spinne?', options: ['6', '8', '10', '12'], answer: 1, kids: true },
	{
		q: 'Welche Farbe entsteht aus Blau und Gelb?',
		options: ['Lila', 'Orange', 'Grün', 'Braun'],
		answer: 2,
		kids: true
	},
	{
		q: 'Welches Tier ist das größte an Land?',
		options: ['Giraffe', 'Nashorn', 'Elefant', 'Nilpferd'],
		answer: 2,
		kids: true
	},
	{ q: 'Wie viele Tage hat eine Woche?', options: ['5', '6', '7', '8'], answer: 2, kids: true },
	{
		q: 'Was fressen Pandas am liebsten?',
		options: ['Bambus', 'Fisch', 'Bananen', 'Gras'],
		answer: 0,
		kids: true
	},
	{
		q: 'Welcher Planet ist der Sonne am nächsten?',
		options: ['Venus', 'Mars', 'Merkur', 'Erde'],
		answer: 2,
		kids: false
	},
	{
		q: 'Wie heißt die Hauptstadt von Österreich?',
		options: ['Graz', 'Salzburg', 'Innsbruck', 'Wien'],
		answer: 3,
		kids: true
	},
	{
		q: 'Wie viele Minuten hat eine Stunde?',
		options: ['30', '60', '90', '100'],
		answer: 1,
		kids: true
	},
	{
		q: 'Welches Tier legt Eier?',
		options: ['Kuh', 'Huhn', 'Pferd', 'Hund'],
		answer: 1,
		kids: true
	},
	{
		q: 'Aus welchem Land kommt ursprünglich die Pizza?',
		options: ['Spanien', 'Griechenland', 'Italien', 'Frankreich'],
		answer: 2,
		kids: true
	},
	{ q: 'Wie viele Kontinente gibt es?', options: ['5', '6', '7', '8'], answer: 2, kids: false },
	{
		q: 'Welcher Fluss fließt am längsten durch Deutschland?',
		options: ['Elbe', 'Rhein', 'Donau', 'Main'],
		answer: 1,
		kids: false
	},
	{
		q: 'Was misst ein Thermometer?',
		options: ['Gewicht', 'Länge', 'Temperatur', 'Zeit'],
		answer: 2,
		kids: true
	},
	{ q: 'Wie viele Seiten hat ein Würfel?', options: ['4', '6', '8', '12'], answer: 1, kids: true },
	{
		q: 'Welches Gas brauchen wir zum Atmen?',
		options: ['Sauerstoff', 'Stickstoff', 'Helium', 'Kohlendioxid'],
		answer: 0,
		kids: true
	},
	{
		q: 'In welcher Jahreszeit fallen die Blätter?',
		options: ['Frühling', 'Sommer', 'Herbst', 'Winter'],
		answer: 2,
		kids: true
	},
	{
		q: 'Wie viele Spieler hat eine Fußballmannschaft auf dem Feld?',
		options: ['9', '10', '11', '12'],
		answer: 2,
		kids: true
	},
	{
		q: 'Welches Instrument hat schwarze und weiße Tasten?',
		options: ['Geige', 'Klavier', 'Trompete', 'Gitarre'],
		answer: 1,
		kids: true
	},
	{ q: 'Was ist 7 mal 8?', options: ['54', '56', '58', '64'], answer: 1, kids: true },
	{
		q: 'Welches Meer liegt im Norden Deutschlands?',
		options: ['Mittelmeer', 'Nordsee', 'Rotes Meer', 'Schwarzes Meer'],
		answer: 1,
		kids: true
	},
	{
		q: 'Wie heißt ein Baby-Känguru?',
		options: ['Welpe', 'Joey', 'Kitz', 'Fohlen'],
		answer: 1,
		kids: false
	},
	{
		q: 'Welches Organ pumpt das Blut durch den Körper?',
		options: ['Lunge', 'Leber', 'Herz', 'Magen'],
		answer: 2,
		kids: true
	},
	{
		q: 'Wie viele Bundesländer hat Deutschland?',
		options: ['12', '14', '16', '18'],
		answer: 2,
		kids: false
	},
	{
		q: 'Was wird aus einer Raupe?',
		options: ['Käfer', 'Schmetterling', 'Biene', 'Libelle'],
		answer: 1,
		kids: true
	},
	{
		q: 'Welches Tier kann am schnellsten rennen?',
		options: ['Löwe', 'Gepard', 'Pferd', 'Hase'],
		answer: 1,
		kids: true
	},
	{
		q: 'Bei wie viel Grad Celsius gefriert Wasser?',
		options: ['0', '10', '-10', '4'],
		answer: 0,
		kids: true
	},
	{
		q: 'Welcher Vogel kann nicht fliegen?',
		options: ['Adler', 'Pinguin', 'Spatz', 'Möwe'],
		answer: 1,
		kids: true
	},
	{
		q: 'Wie viele Zähne hat ein Erwachsener normalerweise?',
		options: ['20', '28', '32', '36'],
		answer: 2,
		kids: false
	},
	{
		q: 'Welche Form hat ein Stoppschild?',
		options: ['Kreis', 'Dreieck', 'Achteck', 'Quadrat'],
		answer: 2,
		kids: false
	},
	{
		q: 'Was ist der größte Ozean der Erde?',
		options: ['Atlantik', 'Indischer Ozean', 'Pazifik', 'Arktischer Ozean'],
		answer: 2,
		kids: false
	},
	{
		q: 'Wie viele Farben hat ein Regenbogen meistens?',
		options: ['5', '6', '7', '9'],
		answer: 2,
		kids: true
	},
	{
		q: 'Welches Obst ist gelb und krumm?',
		options: ['Apfel', 'Banane', 'Kiwi', 'Pflaume'],
		answer: 1,
		kids: true
	},
	{ q: 'Was ist 100 geteilt durch 4?', options: ['20', '25', '30', '40'], answer: 1, kids: false },
	{
		q: 'Welches Tier schläft im Winter lange?',
		options: ['Igel', 'Fuchs', 'Reh', 'Amsel'],
		answer: 0,
		kids: true
	},
	{
		q: 'Aus was wird Butter gemacht?',
		options: ['Sahne', 'Mehl', 'Eiern', 'Öl'],
		answer: 0,
		kids: false
	},
	{ q: 'Wie viele Stunden hat ein Tag?', options: ['12', '20', '24', '48'], answer: 2, kids: true },
	{
		q: 'Welcher Buchstabe kommt im Alphabet nach M?',
		options: ['L', 'N', 'O', 'K'],
		answer: 1,
		kids: true
	},
	{
		q: 'Was leuchtet nachts am Himmel und verändert seine Form?',
		options: ['Sonne', 'Mond', 'Wolke', 'Komet'],
		answer: 1,
		kids: true
	},
	{
		q: 'Wie nennt man gefrorenen Regen in Körnern?',
		options: ['Nebel', 'Tau', 'Hagel', 'Reif'],
		answer: 2,
		kids: false
	},
	{
		q: 'Welches Tier hat einen Rüssel?',
		options: ['Elefant', 'Zebra', 'Bär', 'Krokodil'],
		answer: 0,
		kids: true
	}
];

export const ESTIMATES: EstimateQuestion[] = [
	{ q: 'Wie viele Knochen hat ein erwachsener Mensch?', answer: 206, unit: 'Knochen', kids: false },
	{ q: 'Wie hoch ist die Zugspitze?', answer: 2962, unit: 'Meter', kids: false },
	{ q: 'Wie viele Tasten hat ein normales Klavier?', answer: 88, unit: 'Tasten', kids: false },
	{
		q: 'Wie viele Tage dauert es, bis ein Hühnerküken schlüpft?',
		answer: 21,
		unit: 'Tage',
		kids: true
	},
	{ q: 'Wie alt kann eine Riesenschildkröte werden?', answer: 150, unit: 'Jahre', kids: true },
	{ q: 'Wie viele Sekunden hat eine Stunde?', answer: 3600, unit: 'Sekunden', kids: false },
	{ q: 'Wie lang ist eine Giraffenzunge ungefähr?', answer: 50, unit: 'Zentimeter', kids: true },
	{ q: 'Wie viele Herzen hat ein Tintenfisch (Krake)?', answer: 3, unit: 'Herzen', kids: true },
	{ q: 'Wie schnell kann ein Gepard rennen?', answer: 100, unit: 'km/h', kids: true },
	{ q: 'Wie viele Länder grenzen an Deutschland?', answer: 9, unit: 'Länder', kids: false },
	{
		q: 'Wie viele Stufen hat der Eiffelturm bis zur Spitze ungefähr?',
		answer: 1665,
		unit: 'Stufen',
		kids: false
	},
	{ q: 'Wie viel wiegt ein Blauwal-Herz ungefähr?', answer: 180, unit: 'Kilogramm', kids: false },
	{ q: 'Wie viele Stunden schläft ein Koala am Tag?', answer: 20, unit: 'Stunden', kids: true },
	{
		q: 'Wie viele Zähne verbraucht ein Hai im Leben ungefähr (in Tausend)?',
		answer: 30,
		unit: 'Tausend',
		kids: true
	},
	{
		q: 'Wie weit ist der Mond von der Erde entfernt (in Tausend km)?',
		answer: 384,
		unit: 'Tausend km',
		kids: false
	},
	{ q: 'Wie lange braucht Licht von der Sonne zur Erde?', answer: 8, unit: 'Minuten', kids: false },
	{ q: 'Wie viele Eier legt ein Huhn im Jahr ungefähr?', answer: 280, unit: 'Eier', kids: true },
	{ q: 'Wie schwer ist ein neugeborener Elefant?', answer: 100, unit: 'Kilogramm', kids: true },
	{
		q: 'Wie viele Sterne kann man nachts mit bloßem Auge ungefähr sehen?',
		answer: 3000,
		unit: 'Sterne',
		kids: false
	},
	{
		q: 'Wie viele Liter Wasser trinkt ein Elefant am Tag?',
		answer: 150,
		unit: 'Liter',
		kids: true
	},
	{
		q: 'Wie viele Haare hat ein Mensch auf dem Kopf (in Tausend)?',
		answer: 100,
		unit: 'Tausend',
		kids: true
	},
	{
		q: 'Wie lang ist die Chinesische Mauer mit allen Teilen (in Tausend km)?',
		answer: 21,
		unit: 'Tausend km',
		kids: false
	},
	{ q: 'Wie tief ist die tiefste Stelle im Meer?', answer: 11000, unit: 'Meter', kids: false },
	{ q: 'Wie viele Wochen hat ein Jahr?', answer: 52, unit: 'Wochen', kids: true },
	{
		q: 'Wie oft schlägt ein Herz in einer Minute ungefähr?',
		answer: 70,
		unit: 'Schläge',
		kids: true
	},
	{ q: 'Wie alt ist die älteste bekannte Katze geworden?', answer: 38, unit: 'Jahre', kids: true }
];

export const WHO: WhoPrompt[] = [
	{ q: 'Wer von uns würde am ehesten im Supermarkt etwas Lustiges kaufen, das niemand braucht?' },
	{ q: 'Wer von uns schläft am ehesten beim Film ein?' },
	{ q: 'Wer von uns würde am ehesten ein Tier mit nach Hause bringen?' },
	{ q: 'Wer von uns singt am ehesten unter der Dusche?' },
	{ q: 'Wer von uns findet am ehesten den verlorenen Schlüssel?' },
	{ q: 'Wer von uns würde am ehesten Astronaut werden?' },
	{ q: 'Wer von uns isst am ehesten das letzte Stück Kuchen?' },
	{ q: 'Wer von uns lacht am lautesten?' },
	{ q: 'Wer von uns baut die beste Sandburg?' },
	{ q: 'Wer von uns würde am ehesten ein Buch schreiben?' },
	{ q: 'Wer von uns ist morgens am schnellsten fertig?' },
	{ q: 'Wer von uns erzählt die besten Witze?' },
	{ q: 'Wer von uns würde im Urlaub am ehesten verloren gehen?' },
	{ q: 'Wer von uns tanzt am wildesten?' },
	{ q: 'Wer von uns würde am ehesten eine Erfindung machen?' },
	{ q: 'Wer von uns kann am besten trösten?' },
	{ q: 'Wer von uns gewinnt am ehesten ein Wettessen?' },
	{ q: 'Wer von uns würde am ehesten in einer Fernsehshow auftreten?' },
	{ q: 'Wer von uns vergisst am ehesten, wo er oder sie etwas hingelegt hat?' },
	{ q: 'Wer von uns hätte am ehesten einen Dinosaurier als Haustier?' },
	{ q: 'Wer von uns räumt am ehesten freiwillig auf?' },
	{ q: 'Wer von uns würde am ehesten einen Kuchen für alle backen?' },
	{ q: 'Wer von uns kann am längsten still sitzen?' },
	{ q: 'Wer von uns wäre der beste Detektiv?' },
	{ q: 'Wer von uns würde am ehesten barfuß durch den Regen laufen?' },
	{ q: 'Wer von uns kennt die meisten Tiernamen?' },
	{ q: 'Wer von uns würde am ehesten eine Schatzkarte zeichnen?' },
	{ q: 'Wer von uns wäre der lustigste Pirat?' }
];

/** Buchstaben ohne Verwechslungsgefahr (kein I, O, 0, 1) */
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Raum-Code aus vier Buchstaben; `random` liefert Zahlen in [0, 1) */
export function roomCode(random: () => number): string {
	let code = '';
	for (let i = 0; i < 4; i++) code += CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)];
	return code;
}

export function normalizeCode(raw: string): string {
	return raw
		.toUpperCase()
		.replace(/[^A-Z]/g, '')
		.slice(0, 4);
}

export function isRoomCode(value: string): boolean {
	return /^[A-HJ-NP-Z]{4}$/.test(value);
}

/** Name fürs Spiel: getrimmt, ohne Steuerzeichen, eindeutig in der Runde („Lina 2“) */
export function playerName(raw: string, taken: string[]): string {
	const base =
		raw
			// eslint-disable-next-line no-control-regex
			.replace(/[\u0000-\u001f\u007f]/g, '')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, NAME_MAX) || 'Gast';
	const lower = taken.map((t) => t.toLowerCase());
	if (!lower.includes(base.toLowerCase())) return base;
	for (let n = 2; n < 100; n++) {
		const next = `${base.slice(0, NAME_MAX - 3)} ${n}`;
		if (!lower.includes(next.toLowerCase())) return next;
	}
	return base;
}

/** Fragen für eine Partie: gemischt, ohne Wiederholung aus den letzten Partien (soweit möglich) */
export function pickQuestions<T extends { q: string; kids?: boolean }>(
	bank: T[],
	count: number,
	random: () => number,
	options: { level?: Level; used?: string[] } = {}
): T[] {
	const pool = bank.filter((b) => options.level !== 'kinder' || b.kids !== false);
	const fresh = pool.filter((b) => !options.used?.includes(b.q));
	const source = fresh.length >= count ? fresh : pool;
	const shuffled = [...source];
	for (let i = shuffled.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
	}
	return shuffled.slice(0, count);
}

/** Quiz: 500 für richtig, bis zu 500 extra für Tempo */
export function quizPoints(correct: boolean, msLeft: number, msTotal: number): number {
	if (!correct || msTotal <= 0) return 0;
	const speed = Math.max(0, Math.min(1, msLeft / msTotal));
	return 500 + Math.round(500 * speed);
}

/**
 * Schätzen: die nächsten drei bekommen 1000, 600 und 300 Punkte, ein Volltreffer 1500.
 * Gleich weit daneben heißt gleich viele Punkte.
 */
export function estimatePoints(
	answers: { playerId: string; value: number }[],
	truth: number
): Record<string, number> {
	const out: Record<string, number> = {};
	const diffs = [...new Set(answers.map((a) => Math.abs(a.value - truth)))].sort((a, b) => a - b);
	const prizes = [1000, 600, 300];
	for (const a of answers) {
		const diff = Math.abs(a.value - truth);
		const rank = diffs.indexOf(diff);
		out[a.playerId] = diff === 0 ? 1500 : (prizes[rank] ?? 0);
	}
	return out;
}

/**
 * Wer von uns: wer mit der Mehrheit stimmt, bekommt 500; wer die meisten Stimmen hat, 200
 * „Ruhm-Punkte“ (bei Gleichstand alle Spitzenreiter).
 */
export function whoPoints(votes: { playerId: string; target: string }[]): {
	points: Record<string, number>;
	counts: Record<string, number>;
	top: string[];
} {
	const counts: Record<string, number> = {};
	for (const v of votes) counts[v.target] = (counts[v.target] ?? 0) + 1;
	const max = Math.max(0, ...Object.values(counts));
	const top = max ? Object.keys(counts).filter((k) => counts[k] === max) : [];
	const points: Record<string, number> = {};
	for (const v of votes) {
		if (top.includes(v.target)) points[v.playerId] = (points[v.playerId] ?? 0) + 500;
	}
	for (const t of top) points[t] = (points[t] ?? 0) + 200;
	return { points, counts, top };
}

/** Schätzwert vom Handy: Ziffern, Punkte als Tausender, Komma als Dezimalstelle */
export function parseEstimate(raw: string): number | null {
	const cleaned = raw.trim().replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
	if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
	const n = Number(cleaned);
	return Number.isFinite(n) && Math.abs(n) < 1e9 ? n : null;
}

/** Platzierung mit Gleichstand (1, 2, 2, 4) */
export function ranking<T extends { score: number }>(players: T[]): (T & { place: number })[] {
	const sorted = [...players].sort((a, b) => b.score - a.score);
	return sorted.map((p) => ({ ...p, place: sorted.findIndex((q) => q.score === p.score) + 1 }));
}

/** Spielstand als Satz zum Vorlesen („Lina führt mit 1.500 Punkten, dahinter Ben mit 900.“) */
export function partyStandings(players: { name: string; score: number }[]): string {
	const board = ranking(players);
	if (!board.length) return 'Noch spielt niemand mit.';
	const fmt = new Intl.NumberFormat('de-DE');
	const leaders = board.filter((p) => p.place === 1);
	const pts = (n: number) => `${fmt.format(n)} ${n === 1 ? 'Punkt' : 'Punkten'}`;
	const head =
		leaders.length > 1
			? `Gleichstand: ${leaders.map((p) => p.name).join(' und ')} mit je ${pts(leaders[0].score)}.`
			: `${leaders[0].name} führt mit ${pts(leaders[0].score)}.`;
	const rest = board.filter((p) => p.place !== 1).slice(0, 2);
	return rest.length
		? `${head} Dahinter ${rest.map((p) => `${p.name} mit ${fmt.format(p.score)}`).join(', ')}.`
		: head;
}

export type WordCard = { q: string; alt: string[]; kids: boolean };

/** Begriffe fürs Kritzel-Duell: gut malbar, mit Nebenwörtern, die auch zählen */
export const WORDS: WordCard[] = [
	{ q: 'Haus', alt: ['häuschen'], kids: true },
	{ q: 'Sonne', alt: [], kids: true },
	{ q: 'Katze', alt: ['kater', 'mieze'], kids: true },
	{ q: 'Hund', alt: ['hündchen', 'welpe'], kids: true },
	{ q: 'Baum', alt: [], kids: true },
	{ q: 'Auto', alt: ['wagen'], kids: true },
	{ q: 'Fahrrad', alt: ['rad'], kids: true },
	{ q: 'Fisch', alt: [], kids: true },
	{ q: 'Blume', alt: ['rose', 'tulpe'], kids: true },
	{ q: 'Schneemann', alt: [], kids: true },
	{ q: 'Rakete', alt: [], kids: true },
	{ q: 'Pizza', alt: [], kids: true },
	{ q: 'Eis', alt: ['eiscreme', 'eistüte', 'eiswaffel'], kids: true },
	{ q: 'Brille', alt: [], kids: true },
	{ q: 'Regenschirm', alt: ['schirm'], kids: true },
	{ q: 'Schmetterling', alt: [], kids: true },
	{ q: 'Schnecke', alt: [], kids: true },
	{ q: 'Giraffe', alt: [], kids: true },
	{ q: 'Elefant', alt: [], kids: true },
	{ q: 'Krone', alt: [], kids: true },
	{ q: 'Burg', alt: ['schloss', 'ritterburg'], kids: true },
	{ q: 'Schiff', alt: ['boot', 'dampfer'], kids: true },
	{ q: 'Flugzeug', alt: ['flieger'], kids: true },
	{ q: 'Banane', alt: [], kids: true },
	{ q: 'Apfel', alt: [], kids: true },
	{ q: 'Kuchen', alt: ['torte', 'geburtstagskuchen'], kids: true },
	{ q: 'Drache', alt: ['drachen'], kids: true },
	{ q: 'Gespenst', alt: ['geist'], kids: true },
	{ q: 'Roboter', alt: [], kids: true },
	{ q: 'Zahnbürste', alt: [], kids: true },
	{ q: 'Schere', alt: [], kids: true },
	{ q: 'Gitarre', alt: [], kids: true },
	{ q: 'Luftballon', alt: ['ballon'], kids: true },
	{ q: 'Regenbogen', alt: [], kids: true },
	{ q: 'Mond', alt: [], kids: true },
	{ q: 'Stern', alt: [], kids: true },
	{ q: 'Wolke', alt: [], kids: true },
	{ q: 'Vulkan', alt: [], kids: true },
	{ q: 'Kaktus', alt: [], kids: true },
	{ q: 'Pilz', alt: ['fliegenpilz'], kids: true },
	{ q: 'Spinne', alt: [], kids: true },
	{ q: 'Krake', alt: ['oktopus', 'tintenfisch'], kids: true },
	{ q: 'Dinosaurier', alt: ['dino'], kids: true },
	{ q: 'Einhorn', alt: [], kids: true },
	{ q: 'Pirat', alt: ['seeräuber'], kids: true },
	{ q: 'Zauberer', alt: ['magier', 'hexer'], kids: true },
	{ q: 'Schlüssel', alt: [], kids: true },
	{ q: 'Uhr', alt: ['wecker'], kids: true },
	{ q: 'Bett', alt: [], kids: true },
	{ q: 'Fußball', alt: ['ball'], kids: true },
	{ q: 'Zelt', alt: [], kids: true },
	{ q: 'Lagerfeuer', alt: ['feuer'], kids: true },
	{ q: 'Leuchtturm', alt: [], kids: true },
	{ q: 'Pinguin', alt: [], kids: true },
	{ q: 'Igel', alt: [], kids: true },
	{ q: 'Eule', alt: [], kids: true },
	{ q: 'Maus', alt: [], kids: true },
	{ q: 'Brezel', alt: ['breze'], kids: true },
	{ q: 'Zug', alt: ['eisenbahn', 'lok', 'lokomotive'], kids: true },
	{ q: 'Hubschrauber', alt: ['helikopter'], kids: true },
	{ q: 'Traktor', alt: ['trecker'], kids: true },
	{ q: 'Bagger', alt: [], kids: true },
	{ q: 'Ampel', alt: [], kids: true },
	{ q: 'Schildkröte', alt: [], kids: true },
	{ q: 'Handy', alt: ['smartphone', 'telefon'], kids: true },
	{ q: 'Fernseher', alt: ['tv', 'fernsehen', 'bildschirm'], kids: true },
	{ q: 'Staubsauger', alt: [], kids: false },
	{ q: 'Achterbahn', alt: [], kids: false },
	{ q: 'Eiffelturm', alt: [], kids: false },
	{ q: 'Gartenzwerg', alt: ['zwerg'], kids: false },
	{ q: 'Sonnenbrand', alt: [], kids: false },
	{ q: 'Muskelkater', alt: [], kids: false },
	{ q: 'Schneeballschlacht', alt: [], kids: false },
	{ q: 'Winterschlaf', alt: [], kids: false },
	{ q: 'Zahnfee', alt: [], kids: false },
	{ q: 'Wackelpudding', alt: ['götterspeise', 'wackelpeter'], kids: false },
	{ q: 'Fernbedienung', alt: [], kids: false },
	{ q: 'Stau', alt: ['verkehrsstau'], kids: false },
	{ q: 'Hängematte', alt: [], kids: false },
	{ q: 'Kopfsprung', alt: [], kids: false }
];

/** Für den Vergleich: klein, Umlaute ausgeschrieben, nur Buchstaben und Leerzeichen */
export function normalizeGuess(raw: string): string {
	return raw
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z ]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function editDistance(a: string, b: string): number {
	if (Math.abs(a.length - b.length) > 2) return 3;
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		for (let j = 1; j <= b.length; j++) {
			row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		}
		prev = row;
	}
	return prev[b.length];
}

export type GuessResult = 'richtig' | 'knapp' | 'falsch';

/**
 * Rateversuch prüfen: das Wort (oder ein Nebenwort) allein oder im Satz („ein Haus!“),
 * auch in der Mehrzahl. Ein Buchstabe daneben ist „knapp“.
 */
export function checkGuess(raw: string, card: Pick<WordCard, 'q' | 'alt'>): GuessResult {
	const guess = normalizeGuess(raw);
	if (!guess) return 'falsch';
	const targets = [card.q, ...card.alt].map(normalizeGuess);
	const candidates = [guess, guess.replace(/ /g, ''), ...guess.split(' ')];
	const plural = (c: string, t: string) =>
		c === t || (c.startsWith(t) && ['e', 'n', 'en', 'er', 's', 'es'].includes(c.slice(t.length)));
	if (candidates.some((c) => targets.some((t) => plural(c, t)))) return 'richtig';
	const near = candidates.some((c) =>
		targets.some((t) => t.length >= 4 && editDistance(c, t) === 1)
	);
	return near ? 'knapp' : 'falsch';
}

/** Lückentext als Tipp: „_ _ U _“; level 1 und 2 verraten je einen Buchstaben mehr */
export function wordHint(word: string, level: number): string {
	const letters = [...word.toUpperCase()];
	const order = letters
		.map((_, i) => i)
		.filter((i) => letters[i] !== ' ' && letters[i] !== '-')
		.sort((a, b) => ((a * 7 + 3) % letters.length) - ((b * 7 + 3) % letters.length));
	const reveal = new Set(order.slice(0, Math.min(level, Math.max(0, letters.length - 2))));
	return letters
		.map((ch, i) => (ch === ' ' || ch === '-' ? ch : reveal.has(i) ? ch : '_'))
		.join(' ');
}

/** Kritzeln: wer errät, bekommt 300 plus bis zu 700 fürs Tempo */
export function guessPoints(msLeft: number, msTotal: number): number {
	if (msTotal <= 0) return 0;
	return 300 + Math.round(700 * Math.max(0, Math.min(1, msLeft / msTotal)));
}

/** Kritzeln: wer malt, bekommt 250 je Person, die es errät – höchstens 1.000 */
export function drawerPoints(correct: number): number {
	return Math.min(1000, 250 * Math.max(0, correct));
}

/** Serie im Quiz: ab der zweiten richtigen Antwort in Folge 100 extra je Stufe, bis 300 */
export function streakBonus(streak: number): number {
	return streak < 2 ? 0 : Math.min(300, 100 * (streak - 1));
}

function pick<T>(list: readonly T[], random: () => number): T {
	return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

const INTRO_LINES = [
	'Frage {n}!',
	'Achtung, Frage {n}!',
	'Und weiter mit Frage {n}.',
	'Aufgepasst, jetzt kommt Frage {n}.',
	'Finger auf die Handys – Frage {n}!'
];

/** Was der Moderator zum Start einer Runde sagt */
export function introLine(
	kind: GameKind,
	round: number,
	total: number,
	text: string,
	random: () => number,
	drawer = ''
): string {
	if (kind === 'kritzeln') {
		return round === total
			? `Letzte Runde! ${drawer} malt – alle anderen raten.`
			: `${drawer} greift zum Stift! Alle anderen raten.`;
	}
	const head =
		round === total
			? 'Letzte Frage – jetzt geht es um alles!'
			: round === 1
				? 'Los geht es mit der ersten Frage.'
				: pick(INTRO_LINES, random).replace('{n}', String(round));
	return `${head} ${text}`;
}

export type RevealSummary = {
	kind: GameKind;
	players: number;
	answered: number;
	correct: string[];
	fastest?: string | null;
	exact?: string[];
	closest?: string[];
	top?: string[];
	word?: string;
	drawer?: string;
	streak?: { name: string; count: number } | null;
};

/** Was der Moderator zur Auflösung sagt – mal anerkennend, mal frech, nie gemein */
export function revealLine(s: RevealSummary, random: () => number): string {
	const names = (list: string[]) =>
		list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} und ${list.at(-1)}`;
	if (s.answered === 0) {
		return pick(
			[
				'Hallo? Ist da jemand? Keiner hat geantwortet!',
				'Stille im Studio – niemand hat sich getraut.',
				'Die Handys schlafen wohl schon.'
			],
			random
		);
	}
	if (s.kind === 'quiz') {
		if (s.correct.length === 0) {
			return pick(
				[
					'Autsch! Das wusste niemand.',
					'Null richtige Antworten – die Frage war wohl gemein.',
					'Alle daneben! Das bleibt unter uns.'
				],
				random
			);
		}
		if (s.correct.length === s.players && s.players > 1) {
			return pick(
				[
					'Alle richtig – seid ihr etwa Genies?',
					'Volltreffer für alle! Zu leicht?',
					'Alle haben es gewusst. Respekt!'
				],
				random
			);
		}
		const streak = s.streak && s.streak.count >= 3 ? ` ${s.streak.name} ist on fire!` : '';
		return s.fastest
			? `${pick(['Richtig!', 'Stimmt!', 'Genau!'], random)} Am schnellsten war ${s.fastest}.${streak}`
			: `Richtig ${s.correct.length === 1 ? 'lag' : 'lagen'} ${names(s.correct)}.${streak}`;
	}
	if (s.kind === 'schaetzen') {
		if (s.exact?.length) return `Unglaublich! ${names(s.exact)} hat es ganz genau gewusst!`;
		return s.closest?.length
			? pick(
					[
						`Am nächsten dran: ${names(s.closest)}.`,
						`Gut geschätzt, ${names(s.closest)}!`,
						`${names(s.closest)} hat das beste Bauchgefühl.`
					],
					random
				)
			: 'Niemand war auch nur in der Nähe.';
	}
	if (s.kind === 'wer') {
		return s.top?.length
			? pick(
					[
						`Die Familie hat gesprochen: ${names(s.top)}!`,
						`Eindeutig ${names(s.top)}. Das überrascht niemanden.`,
						`Und der Titel geht an … ${names(s.top)}!`
					],
					random
				)
			: 'Keine Mehrheit – ihr seid euch wohl uneinig.';
	}
	if (!s.correct.length) {
		return `Es war: ${s.word}. Tja, ${s.drawer} – vielleicht lieber Fotos machen?`;
	}
	if (s.correct.length === s.players - 1 && s.players > 2) {
		return `Alle haben es erkannt! ${s.drawer}, du bist ein echtes Maltalent.`;
	}
	return `${s.word}! Als Erstes erkannt hat es ${s.correct[0]}.`;
}

/** Siegerehrung: Trommelwirbel in Worten */
export function podiumLine(winners: string[]): string {
	if (!winners.length) return 'Das war der Spieleabend!';
	if (winners.length > 1) {
		return `Unentschieden! Der Sieg geht gemeinsam an ${winners.join(' und ')}. Applaus!`;
	}
	return `Und der Sieg geht an … ${winners[0]}! Herzlichen Glückwunsch!`;
}

export type PlayerStats = {
	answers: number;
	answerMs: number;
	fastestMs: number | null;
	bestStreak: number;
	exact: number;
	closest: number;
	votes: number;
	drawn: number;
	guessed: number;
	reactions: number;
};

export function emptyStats(): PlayerStats {
	return {
		answers: 0,
		answerMs: 0,
		fastestMs: null,
		bestStreak: 0,
		exact: 0,
		closest: 0,
		votes: 0,
		drawn: 0,
		guessed: 0,
		reactions: 0
	};
}

export type Award = { icon: string; title: string; name: string; detail: string };

/** Ehrenpreise für die Siegerehrung – jeder Preis nur, wenn er verdient ist */
export function awards(players: { name: string; stats: PlayerStats }[]): Award[] {
	const out: Award[] = [];
	const best = (
		score: (s: PlayerStats) => number | null,
		min = 1
	): { name: string; value: number } | null => {
		let top: { name: string; value: number } | null = null;
		for (const p of players) {
			const v = score(p.stats);
			if (v === null || v < min) continue;
			if (!top || v > top.value) top = { name: p.name, value: v };
		}
		return top;
	};
	const fastest = players
		.filter((p) => p.stats.fastestMs !== null)
		.sort((a, b) => (a.stats.fastestMs ?? 0) - (b.stats.fastestMs ?? 0))[0];
	if (fastest) {
		const sec = ((fastest.stats.fastestMs ?? 0) / 1000).toFixed(1).replace('.', ',');
		out.push({
			icon: '🚀',
			title: 'Blitzmerker',
			name: fastest.name,
			detail: `richtig nach ${sec} s`
		});
	}
	const streak = best((s) => s.bestStreak, 3);
	if (streak) {
		out.push({
			icon: '🔥',
			title: 'Feuer-Serie',
			name: streak.name,
			detail: `${streak.value} richtig in Folge`
		});
	}
	const exact = best((s) => s.exact);
	const closest = best((s) => s.closest, 2);
	if (exact) {
		out.push({
			icon: '🎯',
			title: 'Adlerauge',
			name: exact.name,
			detail: `${exact.value}× genau getroffen`
		});
	} else if (closest) {
		out.push({
			icon: '🎯',
			title: 'Bauchgefühl',
			name: closest.name,
			detail: `${closest.value}× am nächsten dran`
		});
	}
	const drawn = best((s) => s.drawn, 2);
	if (drawn) {
		out.push({
			icon: '🎨',
			title: 'Picasso',
			name: drawn.name,
			detail: `${drawn.value}× erraten worden`
		});
	}
	const guessed = best((s) => s.guessed, 2);
	if (guessed) {
		out.push({
			icon: '🕵️',
			title: 'Meisterdetektiv',
			name: guessed.name,
			detail: `${guessed.value} Bilder erraten`
		});
	}
	const votes = best((s) => s.votes, 2);
	if (votes) {
		out.push({
			icon: '👑',
			title: 'Liebling der Familie',
			name: votes.name,
			detail: `${votes.value} Stimmen bekommen`
		});
	}
	const fun = best((s) => s.reactions, 5);
	if (fun) {
		out.push({
			icon: '🥳',
			title: 'Stimmungskanone',
			name: fun.name,
			detail: `${fun.value} Reaktionen geschickt`
		});
	}
	if (players.length > 1) {
		const slow = best((s) => (s.answers >= 2 ? s.answerMs / s.answers : null), 0);
		if (slow && !out.some((a) => a.name === slow.name && a.icon === '🚀')) {
			out.push({
				icon: '🐢',
				title: 'Die Ruhe selbst',
				name: slow.name,
				detail: `im Schnitt ${(slow.value / 1000).toFixed(1).replace('.', ',')} s Bedenkzeit`
			});
		}
	}
	return out.slice(0, 6);
}
