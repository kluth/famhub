/**
 * Versteht kurze deutsche Sätze von Kindern und Eltern am Tablet.
 * Bewusst regelbasiert: vorhersagbar, offline, schnell und testbar.
 */
import type { DayPart } from '#lib/hourly.js';
import { sizeKindIn, sizeValueIn, type SizeKind } from '#lib/sizes.js';
import { guessTopic, tallyLabel, type RuleTopic } from '../rules.js';
import type { MealSlot } from '#lib/meals.js';
import { classifyWaste, type WasteType } from '#lib/waste.js';
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import { HOLIDAYS } from './holidays.js';
import { parseSpending } from '#lib/money.js';
import {
	parseStapleCount,
	parseStapleLevel,
	parseStockSpeech,
	type StapleLevel
} from '#lib/stock.js';
import type { AbsenceReason } from '#lib/escort.js';
import { spokenAnswer, type PracticeMode } from '#lib/drill.js';
import { subjectIn } from '#lib/schoolwork.js';
import { fold, numberWord, similarity, titleScore, tokenize, type Token } from './text.js';

export const VOICE_WAKE_WORDS = [
	{ value: 'hallo tablet', label: 'Hallo Tablet' },
	{ value: 'hallo computer', label: 'Hallo Computer' },
	{ value: 'hallo kalender', label: 'Hallo Kalender' },
	{ value: 'hallo pinnwand', label: 'Hallo Pinnwand' }
] as const;
export type WakeWord = (typeof VOICE_WAKE_WORDS)[number]['value'];
export const DEFAULT_WAKE_WORD: WakeWord = 'hallo tablet';

export function isWakeWord(value: string): value is WakeWord {
	return VOICE_WAKE_WORDS.some((w) => w.value === value);
}

/** Enthält der (Vosk-)Text das Aktivierungswort als zusammenhängende Wörter? */
export function containsWakeWord(text: string, wake: string): boolean {
	const words = tokenize(text).map((t) => t.norm);
	const target = tokenize(wake).map((t) => t.norm);
	if (target.length === 0) return false;
	for (let i = 0; i + target.length <= words.length; i++) {
		if (target.every((w, j) => words[i + j] === w)) return true;
	}
	return false;
}

export const KIOSK_PAGES = {
	'/kiosk': 'die Startseite',
	'/kiosk/calendar': 'den Kalender',
	'/kiosk/chores': 'die Aufgaben',
	'/kiosk/rewards': 'die Belohnungen',
	'/kiosk/shopping': 'die Einkaufsliste',
	'/kiosk/meals': 'den Essensplan',
	'/kiosk/garden': 'den Garten',
	'/kiosk/geburtstag': 'die Geburtstagsseite',
	'/kiosk/ueben': 'die Übungsseite',
	'/kiosk/lesen': 'die Lese-Seite (Hör mir zu)',
	'/kiosk/brief': 'Elternbrief fotografieren',
	'/kiosk/calendar/week': 'die Woche im Kalender',
	'/kiosk/calendar/month': 'den Monat im Kalender',
	'/kiosk/shopping/vorrat': 'den Vorrat',
	'/kiosk/family': 'die Familienseite',
	'/kiosk/health': 'die Gesundheitsseite',
	'/kiosk/school': 'die Schulseite',
	'/kiosk/tiere': 'die Haustiere',
	'/kiosk/unterwegs': 'die Abfahrten und Wege',
	'/kiosk/ampel': 'die Aufsteh-Ampel',
	'/kiosk/steuer': 'Steuerbeleg fotografieren',
	'/kiosk/karte': 'die Karte (Wohin geht’s?)',
	'/kiosk/spiele': 'den Spieleabend'
} as const;
export type KioskPage = keyof typeof KIOSK_PAGES;

export type CountdownTarget =
	| { kind: 'birthday'; memberId: string | null }
	| { kind: 'special'; key: string }
	| { kind: 'holiday'; title: string }
	| { kind: 'next' };

export type VoiceIntent =
	| { kind: 'help' }
	| { kind: 'cancel' }
	/** „Zurück!“, „Mach das rückgängig“ – letzte Änderung per Sprache zurücknehmen */
	| { kind: 'undo' }
	| { kind: 'thanks' }
	| { kind: 'repeat' }
	| { kind: 'cook.step'; delta: number }
	| { kind: 'cook.amount'; item: string }
	| { kind: 'cook.approve' }
	| { kind: 'cook.end' }
	| { kind: 'meal.rate'; rating: number }
	| { kind: 'party.query' }
	/** „Sing ein Ständchen“, „Wer hat heute Geburtstag?“ – Geburtstagsseite am Tablet */
	| { kind: 'birthday.scene' }
	/** P13b Hausaufgaben und Klassenarbeiten */
	| { kind: 'schoolwork.query'; memberId: string | null }
	| { kind: 'exam.query'; memberId: string | null }
	| { kind: 'schoolwork.done'; subject: string; memberId: string | null }
	/** P13 „Hör mir zu“: Buchseite vorlesen */
	| { kind: 'reading.start' }
	/** P13: Elternbrief am Tablet fotografieren („Ich hab einen Elternbrief“) */
	| { kind: 'letter.scan' }
	/** P13: In Elternbriefen nachsehen („Was stand im Elternbrief zum Sportfest?“); query leer = der neueste */
	| { kind: 'letter.search'; query: string }
	/** P13 Lern-Übungen am Tablet */
	| { kind: 'drill.start'; mode: PracticeMode; memberId: string | null }
	| { kind: 'drill.answer'; value: number | null }
	| { kind: 'drill.self'; ok: boolean }
	| { kind: 'drill.hide'; hidden: boolean }
	| { kind: 'drill.end' }
	/** „Erklär mir …“, „Hilf mir bei den Hausaufgaben“ – erklären statt vorsagen */
	| { kind: 'homework'; question: string }
	/** „Welche Gutscheine haben wir?“ */
	| { kind: 'voucher.query' }
	/** „Was müssen wir für den Ausflug einpacken?“ – Packliste und Wetter am Ziel */
	| { kind: 'outing.pack' }
	| { kind: 'greet' }
	| { kind: 'navigate'; page: KioskPage }
	| { kind: 'time' }
	| { kind: 'date' }
	| { kind: 'weather'; day: number }
	/** Stundenvorhersage (AM-05): „Regnet es heute Nachmittag?“, „… um 17 Uhr?“ */
	| { kind: 'weather.when'; day: number; part: DayPart | null; hour: number | null }
	/** „Wann hört der Regen auf?“ / „Wann fängt es an zu regnen?“ */
	| { kind: 'weather.rain'; stop: boolean }
	/** „Wann kann ich Rasen mähen?“ – das nächste trockene Fenster */
	| { kind: 'weather.dry' }
	/** „Kommt ein Gewitter?“ – Kurzfrist-Unwetter (JJ-17) */
	| { kind: 'weather.storm' }
	| { kind: 'meal'; day: number; slot: MealSlot | null }
	/** Essensvorschläge: für einen Tag oder (null) die nächsten Tage */
	| { kind: 'mealplan'; day: number | null }
	| { kind: 'agenda'; day: number }
	| { kind: 'waste'; type: WasteType | null }
	| { kind: 'countdown'; target: CountdownTarget }
	| { kind: 'points' }
	| { kind: 'turn'; turnId: string | null }
	| { kind: 'jar' }
	| { kind: 'chores.list' }
	| { kind: 'chores.done'; choreIds: string[] }
	| { kind: 'shopping.add'; items: string[]; listId: string | null }
	| { kind: 'shopping.read'; listId: string | null }
	| { kind: 'timer'; seconds: number; label: string }
	| { kind: 'timer.query'; label: string | null }
	| { kind: 'timer.stop'; label: string | null }
	/** Freie Wissensfrage („Warum ist der Himmel blau?“) – beantwortet die KI kindgerecht */
	| { kind: 'ask'; question: string }
	| { kind: 'joke' }
	| { kind: 'boredom' }
	| { kind: 'sleepWhere'; name: string }
	/** „Was hat Leo diesen Monat geschafft?“ – Monatsrückblick der Erfolge-Wand (AM-09) */
	| { kind: 'milestones.month'; memberId: string | null; last: boolean }
	/** „Ich habe einen schweren Tag“ (P18): kein Necken heute, einfühlsame Antwort */
	| { kind: 'hardDay' }
	/** „Ich bin zu Hause“ (P18): Kind ist angekommen – stille Push an die Eltern */
	| { kind: 'arrived' }
	/** Putz-Modus: 60 Sekunden kein Tippen */
	| { kind: 'clean' }
	/** Gute-Nacht-Geschichte, optional mit Thema („über einen Drachen“) */
	| { kind: 'story'; topic: string | null }
	/** „Ben ist heute krank“: Ausfall von–bis (Tage ab heute) */
	| { kind: 'absence'; reason: AbsenceReason; from: number; to: number }
	/** „Ben darf morgen bis 9 schlafen“, „Lina geht heute um 20 Uhr ins Bett“ (P8) */
	| { kind: 'time.exception'; which: 'wake' | 'bed'; time: string; day: number }
	/** „Was muss Lina morgen mitnehmen?“ – Tag null: vormittags heute, sonst morgen */
	| { kind: 'pack.query'; day: number | null }
	/** „Ben ist wieder gesund“ */
	| { kind: 'absence.end' }
	/** „Lina geht heute nicht zum Schwimmen“ (back: „… geht doch zum Schwimmen“) */
	| { kind: 'event.skip'; title: string; day: number; back: boolean }
	/** „Lina hat 38,5 Fieber“, „Ben hat Bauchweh“: Verlauf für den Kinderarzt (P7) */
	| { kind: 'symptom'; temperature: number | null; text: string | null }
	/** „Wie war Linas Fieber?“, „Fieberverlauf Ben“ */
	| { kind: 'symptom.history' }
	/** „Lina hat Ibuprofen bekommen“ – Medikament abhaken (bei Bedarf mit Abstands-Warnung) */
	| { kind: 'dose.give'; name: string }
	/** „Neue Regel: Süßes nur nach dem Mittagessen“ – geht an die Eltern zum Daumen */
	| { kind: 'rule.add'; text: string }
	/** „Welche Regeln gelten für Medien?“ */
	| { kind: 'rules'; topic: RuleTopic | null }
	/** Adventskalender: Türchen von heute öffnen (nur das angemeldete Kind) */
	| { kind: 'advent' }
	/** Schatzsuche: aktuellen Hinweis vorlesen */
	| { kind: 'hunt' }
	/** Wichteln: eigenes Los (nur angemeldet) */
	| { kind: 'wichtel' }
	/** „Wir haben Besuch“, „Party bis 23 Uhr“, „Besuch ist weg“ */
	| {
			kind: 'company';
			mode: 'visitors' | 'party';
			on: boolean;
			time: string | null;
			hours: number | null;
	  }
	/** „Kamera aus“ (1 Stunde), „Kamera an“ */
	| { kind: 'camera'; off: boolean; minutes: number }
	/** „Was speicherst du?“ */
	| { kind: 'privacy' }
	/** „Das war Ben“: die letzte Aktion gehört jemand anderem */
	| { kind: 'speaker.fix'; memberId: string }
	/** Geschenk-Planer: was noch fehlt (nur Eltern) */
	| { kind: 'gifts.missing' }
	/** „Wo ist Mama?“, „Wann kommt Papa wieder?“ (P16): Abwesenheit kindgerecht mit Countdown */
	| { kind: 'whereis'; memberId: string | null; word: 'mama' | 'papa' | null }
	/** P2: „Was hat Lina morgen für Stunden?“ */
	| { kind: 'schedule'; day: number; memberId: string | null }
	/** P2: „Wann fährt der nächste Bus?“ */
	| { kind: 'departures' }
	/** P2: „Wer holt Lina heute ab?“ */
	| { kind: 'escort.query'; day: number; escort: 'bring' | 'pick' | null; memberId: string | null }
	/** P2: „Ich kann heute nicht abholen“ */
	| { kind: 'escort.cant'; day: number; escort: 'bring' | 'pick' | null; memberId: string | null }
	| { kind: 'escort.early'; day: number; memberId: string; time: string }
	| { kind: 'course.query'; memberId: string | null }
	| { kind: 'practice.start'; memberId: string | null }
	| { kind: 'practice.stop' }
	| { kind: 'practice.query'; memberId: string | null }
	| { kind: 'size.set'; memberId: string; size: SizeKind; value: string }
	| { kind: 'size.query'; memberId: string | null; size: SizeKind | null }
	/** P2: „Welche Fristen sind offen?“ */
	| { kind: 'deadlines' }
	/** P2: „Wann hatte Lina zuletzt Ibuprofen?“ */
	| { kind: 'dose.last'; name: string | null; memberId: string | null }
	/** P2: „Was hab ich verpasst?“ */
	| { kind: 'missed' }
	| { kind: 'tell'; memberId: string; text: string }
	| { kind: 'event.add'; day: number; time: string | null; title: string; memberIds: string[] }
	| { kind: 'picnic.fill' }
	| { kind: 'picnic.cart' }
	| { kind: 'picnic.enough' }
	/** P9: „Rewe 34,20“ – Ausgabe ins Haushaltsbuch */
	| { kind: 'expense.add'; store: string; cents: number }
	/** P9: „Wie viel haben wir diesen Monat ausgegeben?“ */
	| { kind: 'budget.query' }
	/** P9: „Welche Rechnungen sind offen?“ */
	| { kind: 'bills.open' }
	/** P9: „Die Stadtwerke-Rechnung ist bezahlt“ */
	| { kind: 'bill.paid'; query: string }
	/** P9: „Reste Bolognese“, „Die Sahne ist angebrochen“ */
	| { kind: 'stock.add'; stock: 'leftover' | 'opened'; name: string }
	/** P12: „Ich schlage vor, dass wir am Sonntag in den Zoo gehen“ – ins Vorschlags-Postfach */
	| { kind: 'proposal'; text: string }
	/** P12: „Wie viel Medienzeit habe ich noch?“ */
	| { kind: 'media.query' }
	/** P20: „Haben wir noch Fiebersaft?“ – Hausapotheke */
	| { kind: 'cabinet.query'; query: string }
	/** P20: „Darf Ben wieder in die Schule?“ */
	| { kind: 'back.school'; memberId: string | null }
	| { kind: 'pet.done'; petId: string; task: string | null }
	| { kind: 'prep.ask'; query: string; question: string }
	| { kind: 'prep.read'; query: string }
	| { kind: 'school.note'; memberId: string | null; text: string }
	| { kind: 'school.read'; memberId: string | null }
	| { kind: 'pet.query'; petId: string | null }
	/** P9: „Was ist noch übrig?“ */
	| { kind: 'stock.query' }
	/** P9: „Mehl wird knapp“ – Grundvorrat */
	| { kind: 'staple.level'; name: string; level: StapleLevel }
	/** P9: „Wir haben noch 3 Rollen Klopapier“ */
	| { kind: 'staple.count'; name: string; count: number }
	| { kind: 'week.brief'; next: boolean }
	/** Strichliste: „Ben hatte ein Eis“ */
	| { kind: 'tally'; memberId: string; label: string }
	/** Befehl aus dem Befehlsregister (von der KI gewählt; Angaben als Name → gesprochener Wert) */
	| { kind: 'command'; id: string; args: { name: string; value: string }[] }
	| { kind: 'unknown' };

export type VoiceContext = {
	/** YYYY-MM-DD in der Zeitzone der Familie */
	today: string;
	/** alias: wie die Kinder die Person nennen („Papa“, „Oma“) */
	members: { id: string; name: string; alias?: string | null }[];
	/** Heute fällige Aufgaben */
	chores: { id: string; title: string }[];
	lists: { id: string; name: string }[];
	/** Countdowns der Familie (ohne Geburtstage) */
	specials: { key: string; title: string }[];
	/** „Wer ist dran?“-Reihenfolgen */
	turns?: { id: string; title: string }[];
	/** Laufende Medikamente (Namen zum Abhaken per Sprache) */
	meds?: { name: string }[];
	/** Hausapotheke (Namen) */
	cabinet?: { name: string }[];
	/** Haustiere (P20c): nur Namen – Tiere werden nie angesprochen */
	pets?: { id: string; name: string }[];
	wakeWord?: string;
};

export type ParsedUtterance = {
	intent: VoiceIntent;
	/** Ausdrücklich genannt: „Ich bin Emma“, „Hier ist Paul“ */
	speakerId: string | null;
	/** Im Satz erwähnte Mitglieder in Reihenfolge */
	mentionedIds: string[];
	/** Spricht jemand von sich („ich“, „mein“)? */
	firstPerson: boolean;
};

// ---------------------------------------------------------------------------

const LEADING_FILLERS = new Set([
	'hallo',
	'hey',
	'hi',
	'ok',
	'okay',
	'aehm',
	'aeh',
	'hm',
	'hmm',
	'also',
	'famhub',
	'fam',
	'hub',
	'tablet'
]);

export function stripLeading(tokens: Token[], wake?: string): Token[] {
	const wakeWords = new Set(wake ? tokenize(wake).map((t) => t.norm) : []);
	let i = 0;
	while (
		i < tokens.length &&
		(LEADING_FILLERS.has(tokens[i].norm) || wakeWords.has(tokens[i].norm))
	)
		i++;
	return tokens.slice(i);
}

function nameMatches(spoken: string, name: string): boolean {
	if (spoken === name) return true;
	if (spoken === `${name}s` || spoken === `${name}es`) return true; // Genitiv
	return name.length >= 4 && similarity(spoken, name) >= 0.8;
}

/** Index (erstes Wort), an dem ein Mitgliedsname im Satz steht, oder -1. */
function findName(tokens: Token[], name: string): number {
	const parts = tokenize(name).map((t) => t.norm);
	if (parts.length === 0) return -1;
	for (let i = 0; i + parts.length <= tokens.length; i++) {
		if (parts.every((p, j) => nameMatches(tokens[i + j].norm, p))) return i;
	}
	// Mehrteilige Namen („Oma Gisela“) auch am markanten letzten Teil erkennen
	if (parts.length > 1) {
		const last = parts[parts.length - 1];
		const idx = tokens.findIndex((t) => last.length >= 4 && nameMatches(t.norm, last));
		if (idx >= 0) return idx;
	}
	return -1;
}

const GREET_WORDS = new Set(['ich', 'bin', 'hier', 'ist', 'heisse', 'spricht', 'und', 'das']);
const FIRST_PERSON = new Set(['ich', 'mein', 'meine', 'meinen', 'meinem', 'meiner', 'mir', 'mich']);

/** Genannter Tag als Abstand zu heute, oder null, wenn kein Tag vorkommt. */
export function mentionedDay(w: string[], today: string): number | null {
	if (w.includes('heute') || w.includes('jetzt') || w.includes('gleich') || w.includes('nachher'))
		return w.includes('morgen') && !w.includes('heute') ? 1 : 0;
	const offset = dayOffset(w, today);
	if (offset > 0) return offset;
	const weekday = WEEKDAYS.some((d) => w.includes(d) || w.includes(`${d}s`));
	return weekday ? offset : null;
}

const WEEKDAYS = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag'];

export function dayOffset(w: string[], today: string): number {
	if (w.includes('uebermorgen')) return 2;
	// „am Wochenende“ = der nächste Samstag (am Wochenende selbst: heute)
	if (w.includes('wochenende')) {
		const wd = isoWeekday(today);
		return wd >= 6 ? 0 : 6 - wd;
	}
	if (w.includes('morgen') && !w.includes('heute')) return 1;
	const idx = WEEKDAYS.findIndex((d) => w.includes(d) || w.includes(`${d}s`));
	if (idx >= 0) return (idx + 1 - isoWeekday(today) + 7) % 7;
	return 0;
}

function hasPhrase(w: string[], phrase: string): boolean {
	const p = phrase.split(' ');
	for (let i = 0; i + p.length <= w.length; i++) {
		if (p.every((x, j) => w[i + j] === x)) return true;
	}
	return false;
}

const NAV_VERBS = new Set([
	'zeig',
	'zeige',
	'zeigen',
	'oeffne',
	'oeffnen',
	'geh',
	'gehe',
	'gehen',
	'wechsel',
	'wechsle',
	'wechseln',
	'zurueck'
]);
const PAGE_WORDS: [string[], KioskPage][] = [
	[['kalender', 'termine', 'terminkalender'], '/kiosk/calendar'],
	[['essensplan', 'speiseplan', 'essen', 'wochenplan'], '/kiosk/meals'],
	[['einkaufsliste', 'einkaufslisten', 'einkauf', 'einkaufen', 'liste'], '/kiosk/shopping'],
	[['aufgaben', 'aufgabe', 'aemtchen', 'dienste'], '/kiosk/chores'],
	[['belohnungen', 'belohnung', 'punkte', 'punktestand'], '/kiosk/rewards'],
	[['garten', 'gewohnheiten', 'pflanzen', 'blumen'], '/kiosk/garden'],
	[['startseite', 'start', 'anfang', 'uebersicht', 'pinnwand', 'home'], '/kiosk']
];

function pageFrom(w: string[]): KioskPage | null {
	for (const [words, page] of PAGE_WORDS) if (words.some((x) => w.includes(x))) return page;
	return null;
}

// --- Einkaufsliste -----------------------------------------------------------

const SHOP_VERBS = new Set([
	'schreib',
	'schreibe',
	'schreibt',
	'schreiben',
	'setz',
	'setze',
	'setzt',
	'setzen',
	'pack',
	'packe',
	'packt',
	'packen',
	'tu',
	'tue',
	'tun',
	'fueg',
	'fuege',
	'fuegen',
	'nimm',
	'notier',
	'notiere',
	'notieren',
	'merk',
	'merke',
	'brauchen',
	'braucht',
	'fehlt',
	'fehlen',
	'kaufen',
	'kauft',
	'kauf',
	'besorgen',
	'besorgt',
	'aufschreiben',
	'mitbringen',
	'mitnehmen',
	'holen'
]);
/** Am Satzende: „… aufschreiben“, „… mitbringen“ */
const NOTE_VERBS = new Set(['aufschreiben', 'notieren', 'mitbringen', 'besorgen', 'merken']);
const QUESTION_WORDS = new Set(['was', 'wer', 'wie', 'wann', 'warum', 'wo', 'welche', 'welcher']);
const ITEM_FILLERS = new Set([
	'mal',
	'dann',
	'ausserdem',
	'zusaetzlich',
	'bitte',
	'doch',
	'noch',
	'auch',
	'uns',
	'wir',
	'ihr',
	'du',
	'dass',
	'es',
	'mir',
	'einfach',
	'kannst',
	'koenntest',
	'kann',
	'man',
	'dazu',
	'hinzu',
	'drauf',
	'oben',
	'neu'
]);
const ITEM_ARTICLES = new Set([
	'die',
	'den',
	'das',
	'der',
	'ein',
	'eine',
	'einen',
	'etwas',
	'paar',
	'neue',
	'neuen',
	'frische',
	'frischen'
]);
const LIST_PREPS = new Set(['auf', 'zur', 'zu', 'in', 'an', 'fuer']);
const LIST_ARTICLES = new Set(['die', 'der', 'den', 'unsere', 'unserer', 'meine', 'eure']);

function isListWord(norm: string) {
	return norm === 'liste' || norm === 'einkaufszettel' || norm.endsWith('liste');
}

export function matchList(word: string, lists: VoiceContext['lists']): string | null {
	if (!word) return null;
	for (const l of lists) {
		const name = fold(l.name);
		if (
			name === word ||
			similarity(name, word) >= 0.8 ||
			(word.length >= 4 && name.startsWith(word))
		)
			return l.id;
	}
	return null;
}

function findListId(tokens: Token[], markerIdx: number, lists: VoiceContext['lists']) {
	const marker = tokens[markerIdx]?.norm ?? '';
	if (marker.endsWith('liste') && marker !== 'liste' && marker !== 'einkaufsliste') {
		const id = matchList(marker.slice(0, -'liste'.length), lists);
		if (id) return id;
	}
	// „auf die Drogerie-Liste“, „auf die Liste für die Drogerie“
	for (const t of [
		...tokens.slice(Math.max(0, markerIdx - 2), markerIdx),
		...tokens.slice(markerIdx + 1)
	]) {
		const id = matchList(t.norm, lists);
		if (id) return id;
	}
	return null;
}

function cleanItem(tokens: Token[]): string {
	let part = tokens.filter((t) => !ITEM_FILLERS.has(t.norm));
	while (part.length > 1 && ITEM_ARTICLES.has(part[0].norm)) part = part.slice(1);
	if (part.length === 1 && ITEM_ARTICLES.has(part[0].norm)) return '';
	return part
		.map((t) => t.raw)
		.join(' ')
		.slice(0, 80);
}

/** Artikel aus „Schreib Milch und zwei Gurken auf die Einkaufsliste“. */
export function extractShoppingItems(tokens: Token[], lists: VoiceContext['lists']) {
	const markerIdx = tokens.findIndex((t) => isListWord(t.norm));
	let end = tokens.length;
	if (markerIdx >= 0) {
		end = markerIdx;
		while (end > 0 && LIST_ARTICLES.has(tokens[end - 1].norm)) end--;
		while (end > 0 && LIST_PREPS.has(tokens[end - 1].norm)) end--;
		// Name der Liste zwischen Artikel und „Liste“ („auf die Drogerie Liste“)
		if (end < markerIdx && matchList(tokens[markerIdx - 1].norm, lists))
			end = Math.min(end, markerIdx - 1);
	}
	const verbIdx = tokens.slice(0, end).findLastIndex((t) => SHOP_VERBS.has(t.norm));
	let region = verbIdx >= 0 ? tokens.slice(verbIdx + 1, end) : tokens.slice(0, end);
	// „Milch brauchen wir“: Artikel stehen vor dem Verb
	if (region.every((t) => ITEM_FILLERS.has(t.norm)) && verbIdx > 0)
		region = tokens.slice(0, verbIdx);

	const items: string[] = [];
	let current: Token[] = [];
	for (const t of region) {
		if (t.norm === 'und' || t.norm === 'sowie' || t.norm === 'oder') {
			items.push(cleanItem(current));
			current = [];
		} else {
			current.push(t);
			if (t.comma) {
				items.push(cleanItem(current));
				current = [];
			}
		}
	}
	items.push(cleanItem(current));
	return {
		items: items.filter(Boolean).slice(0, 5),
		listId: markerIdx >= 0 ? findListId(tokens, markerIdx, lists) : null
	};
}

const TIMER_WORDS = new Set(['timer', 'wecker', 'stoppuhr', 'sanduhr', 'countdown', 'eieruhr']);
const TIMER_UNITS: Record<string, number> = {
	sekunde: 1,
	sekunden: 1,
	sek: 1,
	minute: 60,
	minuten: 60,
	min: 60,
	minuetchen: 60,
	stunde: 3600,
	stunden: 3600
};
/** Zahlwörter für Stunden und Uhrzeiten („bis elf“, „zwei Stunden“) */
const SMALL_NUMBERS: Record<string, number> = {
	ein: 1,
	eine: 1,
	einer: 1,
	eins: 1,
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
	zwoelf: 12,
	mitternacht: 24
};
const TIMER_NUMBERS: Record<string, number> = {
	elf: 11,
	zwoelf: 12,
	fuenfzehn: 15,
	zwanzig: 20,
	fuenfundzwanzig: 25,
	dreissig: 30,
	vierzig: 40,
	fuenfundvierzig: 45,
	fuenfzig: 50,
	sechzig: 60,
	halbe: 0.5,
	anderthalb: 1.5,
	eineinhalb: 1.5,
	paar: 2
};
const TIMER_FILLERS = new Set([
	'bitte',
	'okay',
	'ok',
	'stell',
	'stelle',
	'starte',
	'start',
	'starten',
	'mach',
	'mache',
	'einen',
	'eine',
	'ein',
	'mal',
	'auf',
	'fuer',
	'fuers',
	'zum',
	'zur',
	'lang',
	'noch',
	'an',
	'jetzt',
	'kannst',
	'du',
	'mir',
	'uns',
	'stellen',
	'machen'
]);
/** Küche (P10): bis 4 Stunden, z. B. Schmorbraten */
export const MAX_TIMER_SECONDS = 4 * 3600;

/**
 * Timer: „Zwei Minuten Zähneputzen“, „Stell einen Timer auf fünf Minuten“,
 * „Timer 30 Sekunden“. Beginnt der Satz nicht mit der Dauer, braucht es ein Wort wie „Timer“.
 */
export function parseTimer(tokens: Token[]): { seconds: number; label: string } | null {
	const w = tokens.map((t) => t.norm);
	const unitIdx = w.findIndex((x, i) => i > 0 && x in TIMER_UNITS);
	if (unitIdx < 1) return null;
	const amountWord = w[unitIdx - 1];
	const amount = numberWord(amountWord) ?? TIMER_NUMBERS[amountWord] ?? null;
	if (amount === null || amount <= 0) return null;
	const before = w.slice(0, unitIdx - 1);
	const startsWithAmount = before.every((x) => TIMER_FILLERS.has(x));
	if (!startsWithAmount && !w.some((x) => TIMER_WORDS.has(x))) return null;
	const seconds = Math.round(amount * TIMER_UNITS[w[unitIdx]]);
	if (seconds < 5 || seconds > MAX_TIMER_SECONDS) return null;
	// „zwei Stunden fernsehen“ ist ein Wunsch, kein Küchen-Timer
	if (
		seconds > 3600 &&
		!w.some((x) => TIMER_WORDS.has(x)) &&
		w.some((x) => /^(fernseh|zock|spiel|handy|tablet|computer|konsole|youtube|medien|tv)/.test(x))
	)
		return null;
	const keep = (t: Token) => !TIMER_FILLERS.has(t.norm) && !TIMER_WORDS.has(t.norm);
	let label = tokens.slice(unitIdx + 1).filter(keep);
	if (label.length === 0) label = tokens.slice(0, unitIdx - 1).filter(keep);
	return {
		seconds,
		label: label
			.map((t) => t.raw)
			.join(' ')
			.slice(0, 30)
	};
}

const TIMER_ASK_FILLERS = new Set([
	'wie',
	'lange',
	'wielange',
	'noch',
	'der',
	'die',
	'das',
	'den',
	'dem',
	'ist',
	'sind',
	'braucht',
	'brauchen',
	'dauert',
	'laeuft',
	'laufen',
	'timers',
	'alle',
	'gerade',
	'jetzt',
	'denn',
	'eigentlich',
	'bis',
	'fertig',
	'zeit',
	'mal',
	'bitte',
	'mach',
	'stopp',
	'stop',
	'stoppe',
	'aus',
	'abbrechen',
	'loeschen',
	'beenden',
	'beende',
	'ausschalten',
	'ausmachen',
	'fuer',
	'vom',
	'von',
	'mein',
	'meinen',
	'unser',
	'unseren',
	'hey',
	'ok',
	'okay'
]);
const TIMER_STOP = [
	'stopp',
	'stop',
	'stoppe',
	'abbrechen',
	'loeschen',
	'beenden',
	'beende',
	'ausschalten',
	'ausmachen',
	'aus'
];

/**
 * Mehrere Timer (P10): „Wie lange noch Kuchen?“, „Wie lange braucht der Nudel-Timer noch?“,
 * „Stopp den Kuchen-Timer“, „Timer aus“. Ohne „Timer“ im Satz nur die Restzeit-Frage
 * mit „wie lange … noch“ (und ohne „bis“: das ist der Countdown).
 */
export function parseTimerAsk(
	tokens: Token[]
): { kind: 'timer.query' | 'timer.stop'; label: string | null } | null {
	const w = tokens.map((t) => t.norm);
	const timerWord = w.some((x) => TIMER_WORDS.has(x) || /(timer|timers|wecker|uhr)$/.test(x));
	const stop = w.some((x) => TIMER_STOP.includes(x));
	const ask =
		(w.includes('lange') || w.includes('wielange')) && w.includes('noch') && !w.includes('bis');
	if (!timerWord && !ask) return null;
	if (!stop && !ask) return null;
	const rest = tokens
		.map((t) => ({ ...t, norm: t.norm.replace(/(timer|wecker|eieruhr)$/, '') }))
		.filter((t) => t.norm && !TIMER_ASK_FILLERS.has(t.norm) && !TIMER_WORDS.has(t.norm));
	// Ohne „Timer“: nur ein kurzer Name („Kuchen“), kein Satz („darf ich fernsehen“)
	if (!timerWord && (!rest.length || rest.length > 2 || rest.some((t) => !/^\p{Lu}/u.test(t.raw))))
		return null;
	const label = rest
		.map((t) => t.raw.replace(/-?(timer|Timer|wecker|Wecker)$/, ''))
		.join(' ')
		.slice(0, 30);
	return { kind: stop ? 'timer.stop' : 'timer.query', label: label || null };
}

/**
 * „Wir haben keine Milch mehr“, „Der Kaffee ist alle“, „Das Klopapier ist leer“:
 * Etwas ist ausgegangen → gehört auf die Liste.
 */
export function extractMissing(tokens: Token[]): string[] {
	const w = tokens.map((t) => t.norm);
	const none = w.findIndex((x) => x === 'kein' || x === 'keine' || x === 'keinen');
	const more = w.lastIndexOf('mehr');
	if (none >= 0 && more > none + 1) {
		const item = cleanItem(tokens.slice(none + 1, more));
		return item ? [item] : [];
	}
	const last = w.at(-1);
	if ((last === 'alle' || last === 'leer' || last === 'aufgebraucht') && w.length >= 3) {
		const verb = w.findLastIndex((x) => x === 'ist' || x === 'sind');
		if (verb > 0) {
			const item = cleanItem(tokens.slice(0, verb));
			return item ? [item] : [];
		}
	}
	return [];
}

// --- Aufgaben ------------------------------------------------------------------

const DONE_WORDS = new Set(['fertig', 'erledigt', 'geschafft', 'gemacht', 'getan', 'durch']);
const HAVE = new Set(['habe', 'hab', 'hat', 'haben', 'hatte', 'bin', 'ist']);

function looksDone(tokens: Token[]): boolean {
	if (tokens.some((t) => DONE_WORDS.has(t.norm))) return true;
	const w = tokens.map((t) => t.norm);
	// „ich habe Zähne geputzt“, „Paul hat sein Zimmer aufgeräumt“
	return (
		w.some((x) => HAVE.has(x)) &&
		tokens.some((t) =>
			/^(ge|zurueckge|rausge|reinge|aufge|ausge|abge|ange|einge|mitge|wegge|zuge|vorge|nachge|hinge|herge)\w{3,}(t|en)$/.test(
				t.norm
			)
		)
	);
}

function matchChores(tokens: Token[], chores: VoiceContext['chores']): string[] {
	const scored = chores
		.map((c) => ({ id: c.id, score: titleScore(c.title, tokens) }))
		.filter((c) => c.score >= 0.5)
		.sort((a, b) => b.score - a.score);
	if (scored.length === 0) return [];
	return scored.filter((c) => c.score === scored[0].score).map((c) => c.id);
}

function matchTurns(tokens: Token[], turns: { id: string; title: string }[]): string[] {
	const scored = turns
		.map((t) => ({ id: t.id, score: titleScore(t.title, tokens) }))
		.filter((t) => t.score >= 0.5)
		.sort((a, b) => b.score - a.score);
	if (scored.length === 0) return [];
	return scored.filter((t) => t.score === scored[0].score).map((t) => t.id);
}

// --- Haushaltsbuch -----------------------------------------------------------------

/** Wörter, die beim Suchen der bezahlten Rechnung nicht zählen */
const BILL_FILLER = new Set(
	'die der das den dem ist sind ich wir habe hab haben von vom fuer an bei rechnung rechnungen gezahlt ueberwiesen beglichen schon jetzt gerade eben heute erledigt und mal bitte'.split(
		' '
	)
);

/** „Ich schlage vor, …“, „Mein Vorschlag: …“, „Ich hab eine Idee: …“ */
export function parseProposalSpeech(text: string): string | null {
	const m = text
		.trim()
		.match(
			/^(?:ich (?:schlage|schlag) vor|ich würde vorschlagen|mein vorschlag(?: ist)?|ich hab(?:e)? (?:einen vorschlag|eine idee))[:,]?\s*(?:dass\s+|,\s*)?(.+)$/i
		);
	if (!m) return null;
	const rest = m[1].trim().replace(/[.!]+$/, '');
	if (rest.length < 3) return null;
	return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** Die ersten `n` Wörter (Aktivierungswort, Füllwörter) aus dem Originaltext entfernen */
function withoutLead(text: string, n: number): string {
	let rest = text;
	for (let i = 0; i < n; i++) rest = rest.replace(/^[^\p{L}\p{N}]*[\p{L}\p{N}]+/u, '');
	return rest.replace(/^[^\p{L}\p{N}]+/u, '');
}

// --- Hauptfunktion ---------------------------------------------------------------

/** So beginnen Wissensfragen (gefaltete Wörter) */
const KNOWLEDGE =
	/^(warum|wieso|weshalb|wie (funktioniert|funktionieren|entsteht|entstehen|macht|machen|kommt|kommen|gross|hoch|weit|alt|schwer|schnell|tief|viele)|was (ist|sind|war|waren) (ein|eine|einer|der|die|das)|was bedeutet|was heisst|wer (war|erfand|hat erfunden|hat die|hat den|hat das)|wo (liegt|leben|lebt|wohnen|wohnt|kommt|kommen)|wann (lebten|lebte|gab es|wurde|wurden|entstand|entstanden)|woraus|wovon|wie lange (lebt|leben|dauert|braucht))\b/;

export function parseUtterance(text: string, ctx: VoiceContext): ParsedUtterance {
	const all = stripLeading(tokenize(text), ctx.wakeWord);
	const w = all.map((t) => t.norm);
	const s = w.join(' ');
	const has = (...words: string[]) => words.some((x) => w.includes(x));

	// Wer spricht, wer wird erwähnt?
	const mentions = ctx.members
		.map((m) => {
			const idx = findName(all, m.name);
			const alias = idx < 0 && m.alias ? findName(all, m.alias) : -1;
			const name = idx < 0 && alias >= 0 && m.alias ? m.alias : m.name;
			return { id: m.id, idx: idx >= 0 ? idx : alias, len: Math.max(1, tokenize(name).length) };
		})
		.filter((m) => m.idx >= 0)
		.sort((a, b) => a.idx - b.idx);
	let speakerId: string | null = null;
	for (const m of mentions) {
		const before = w.slice(Math.max(0, m.idx - 2), m.idx).join(' ');
		if (/(ich bin|hier ist|ich heisse|bin|hier spricht)$/.test(before) || m.idx === 0) {
			speakerId = m.id;
			break;
		}
	}
	const firstPerson = w.some((x) => FIRST_PERSON.has(x));
	const result = (intent: VoiceIntent): ParsedUtterance => ({
		intent,
		speakerId,
		mentionedIds: mentions.map((m) => m.id),
		firstPerson
	});

	if (w.length === 0) return result({ kind: 'unknown' });

	// Nur ein Name oder „Ich bin Emma“ → Begrüßung, danach Rückfrage
	const covered = (i: number) => mentions.some((m) => i >= m.idx && i < m.idx + m.len);
	const nameOnly = mentions.length > 0 && w.every((x, i) => GREET_WORDS.has(x) || covered(i));
	if (nameOnly) {
		speakerId ??= mentions[0].id;
		return result({ kind: 'greet' });
	}

	if (
		/^(zurueck|zurueck bitte|rueckgaengig|das war falsch|falsch|nimm das zurueck|mach (das|es) rueckgaengig|das (bitte )?rueckgaengig( machen)?|stopp (das war falsch|zurueck))$/.test(
			s
		)
	)
		return result({ kind: 'undo' });
	if (/^(nichts|nix|abbrechen|abbruch|stopp|stop|egal|vergiss es|schon gut|nein|nee|ende)$/.test(s))
		return result({ kind: 'cancel' });
	if (/^(danke|dankeschoen|danke schoen|vielen dank|super danke|toll danke)$/.test(s))
		return result({ kind: 'thanks' });
	// ── P11 Fest-Planer: „Wer kommt zum Geburtstag?“ ─
	if (
		has('geburtstag', 'geburtstagsfeier', 'kindergeburtstag', 'party', 'feier', 'fest') &&
		((has('wer') && has('kommt', 'kommen')) || has('zugesagt', 'abgesagt', 'zusagen', 'gaeste'))
	)
		return result({ kind: 'party.query' });
	// ── P13 Elternbriefe: fotografieren und durchsuchen ─
	if (
		/\b(ich (hab|habe)|wir (haben|habn)|hier ist|da ist) (einen |nen |ein |n )?(neuen |zettel |brief )?(eltern)?(brief|zettel)( (von|aus) der (schule|kita))?$/.test(
			s
		) ||
		/\b(eltern)?brief (scannen|fotografieren|einlesen|lesen lassen)\b/.test(s)
	)
		return result({ kind: 'letter.scan' });
	{
		const at = w.findIndex((x) => /^(eltern)?brief(e|en)?$|^elternbriefen?$/.test(x));
		if (
			at >= 0 &&
			(/\bwas (stand|steht|stehen|standen) (da )?(noch )?(im|in dem|in den|in einem)\b/.test(s) ||
				/^(such|suche|durchsuch|durchsuche)\b/.test(s) ||
				/\b(was war|was stand) (im|mit dem) /.test(s))
		) {
			const rest = all.slice(at + 1);
			const from = rest.findIndex((t) =>
				['ueber', 'zu', 'zum', 'zur', 'vom', 'von', 'wegen', 'nach', 'wann'].includes(t.norm)
			);
			const words = (from >= 0 ? rest.slice(from + 1) : [])
				.filter(
					(t) => !['das', 'den', 'die', 'dem', 'der', 'ein', 'eine', 'einem'].includes(t.norm)
				)
				.map((t) => t.raw);
			return result({ kind: 'letter.search', query: words.join(' ').slice(0, 60) });
		}
	}
	// ── P13 „Hör mir zu“: das Kind will vorlesen (nicht „lies mir vor“) ─
	if (
		/\bhoer(e)? mir (mal |bitte |doch )?zu\b/.test(s) ||
		/\bich (will|moechte|moecht|mag|lese|les) (dir |euch )?(mal |jetzt )?(was |etwas |eine seite |aus meinem buch )?vor(lesen)?\b/.test(
			s
		) ||
		/\bdarf ich (dir |euch )?(mal )?(was |etwas )?vorlesen\b/.test(s) ||
		/\b(lesen|vorlesen) ueben\b/.test(s)
	)
		return result({ kind: 'reading.start' });
	// ── P13b Hausaufgaben & Klassenarbeiten: „Was habe ich auf?“, „Mathe-Hausaufgabe fertig“ ─
	{
		const other = (mentions.find((m) => m.id !== speakerId) ?? mentions[0])?.id ?? null;
		const homeworkWord = w.some((x) => /hausaufgabe|hausaufgaben$/.test(x));
		const subject = subjectIn(w);
		// „Arbeit“/„Test“ allein ist zu allgemein („Wann muss Papa zur Arbeit?“) – nur mit Fach
		const examWord =
			w.some((x) =>
				/^(klassenarbeit|klassenarbeiten|schulaufgabe|schulaufgaben|lernplan|lernzielkontrolle|lzk|schulprobe)$/.test(
					x
				)
			) ||
			(!!subject && w.some((x) => /(arbeit|test|probe)$/.test(x)));
		if (
			subject &&
			homeworkWord &&
			has('fertig', 'erledigt', 'geschafft', 'gemacht', 'abhaken', 'abgehakt')
		)
			return result({ kind: 'schoolwork.done', subject, memberId: other });
		if (
			examWord &&
			!has('hilf', 'hilfst', 'helfen', 'erklaer', 'erklaere') &&
			(has(
				'wann',
				'naechste',
				'naechsten',
				'welche',
				'welcher',
				'lernplan',
				'lernen',
				'ueben',
				'heute'
			) ||
				/^(was steht|wie viele tage)/.test(s))
		)
			return result({ kind: 'exam.query', memberId: other });
		if (
			(homeworkWord &&
				has('welche', 'was', 'habe', 'hab', 'hat', 'haben', 'noch', 'offen', 'morgen', 'auf')) ||
			/^was (habe|hab|hast|hat|haben) (ich|du|wir|er|sie|\S+) (heute |noch |morgen |fuer morgen )?auf( fuer (morgen|heute))?$/.test(
				s
			)
		) {
			if (
				!has('hilf', 'hilfst', 'helfen', 'hilfe', 'erklaer', 'erklaere', 'kapiere', 'verstehe') &&
				!has('fertig', 'sind')
			)
				return result({ kind: 'schoolwork.query', memberId: other });
		}
	}
	// ── P13 Lern-Übungen: „Frag mich das Einmaleins“, „Diktat üben“, Antworten ─
	const drillMode: PracticeMode | null = has(
		'einmaleins',
		'malreihe',
		'malreihen',
		'malaufgaben',
		'malrechnen',
		'einmaleinsreihe'
	)
		? 'times'
		: has('diktat')
			? 'diktat'
			: has('lernwoerter', 'lernwort', 'schreibwoerter')
				? 'words'
				: null;
	if (drillMode) {
		if (has('fertig', 'beenden', 'aufhoeren', 'stopp', 'stop', 'schluss', 'genug'))
			return result({ kind: 'drill.end' });
		const other = (mentions.find((m) => m.id !== speakerId) ?? mentions[0])?.id ?? null;
		return result({ kind: 'drill.start', mode: drillMode, memberId: other });
	}
	if (/^(abfrage|lernen) (beenden|aufhoeren|stoppen)$/.test(s))
		return result({ kind: 'drill.end' });
	const spoken = spokenAnswer(s);
	if (spoken !== null) return result({ kind: 'drill.answer', value: spoken });
	if (/^((ich )?weiss (es |ich )?nicht|weiss ich nicht|keine ahnung|kein plan)$/.test(s))
		return result({ kind: 'drill.answer', value: null });
	if (/^(verdecken|verdeck( es| das wort)?|zudecken|abdecken|wort verdecken)$/.test(s))
		return result({ kind: 'drill.hide', hidden: true });
	if (/^(aufdecken|aufdeck|zeig es( wieder)?|zeig das wort( wieder)?|wort aufdecken)$/.test(s))
		return result({ kind: 'drill.hide', hidden: false });
	if (/^((das )?(war|ist|hab ich|hatte ich) )?(richtig|korrekt)$|^(stimmt|geschafft)$/.test(s))
		return result({ kind: 'drill.self', ok: true });
	if (
		/^((das )?(war|ist|hab ich|hatte ich) )?falsch$|^(noch nicht|stimmt nicht|nochmal ueben|muss ich noch ueben)$/.test(
			s
		)
	)
		return result({ kind: 'drill.self', ok: false });
	if (
		/^(erklaer|erklaere|erklaerst du) (mir|uns)\b/.test(s) ||
		(has('hausaufgabe', 'hausaufgaben', 'aufgabe', 'matheaufgabe') &&
			has('hilf', 'hilfst', 'helfen', 'hilfe', 'verstehe', 'erklaer', 'erklaere', 'kapiere'))
	)
		return result({ kind: 'homework', question: text.trim().slice(0, 400) });
	// ── P11 Gutscheine und Ausflug-Packliste ─
	if (has('gutschein', 'gutscheine') && !has('punkte', 'belohnung', 'einloesen', 'eingeloest'))
		return result({ kind: 'voucher.query' });
	if (
		has('ausflug', 'ausflugs', 'packliste') &&
		(has('einpacken', 'packen', 'mitnehmen', 'packliste') || has('wetter'))
	)
		return result({ kind: 'outing.pack' });
	// ── P11 Geburtstag: „Sing ein Ständchen“, „Wer hat heute Geburtstag?“ ─
	if (
		has('staendchen', 'geburtstagslied', 'geburtstagsseite') ||
		/^(sing|spiel|singt) (mal )?(das |ein )?(lied )?(zum geburtstag|happy birthday)/.test(s) ||
		/^wer hat heute geburtstag$/.test(s)
	)
		return result({ kind: 'birthday.scene' });
	// ── P10 Essen bewerten: „Das war lecker“, „Hat mir nicht geschmeckt“ ─
	const rs = s.replace(/^(ich bin|hier ist|hier spricht) [a-z]+ /, '');
	if (
		/^(das |es )?(war|ist) (nicht|gar nicht|ueberhaupt nicht) (so )?(lecker|gut|fein)( heute)?$/.test(
			rs
		) ||
		/^(das |es )?hat (mir |uns )?(nicht|gar nicht|ueberhaupt nicht) (so )?(gut )?geschmeckt$/.test(
			rs
		) ||
		/^(das |es )?(war|ist) (eklig|ekelhaft|nicht meins|bah)$/.test(rs)
	)
		return result({ kind: 'meal.rate', rating: -1 });
	if (
		/^((mmh?|hmm|boah|oh|wow) )?(das |es |essen |das essen )?(war|ist) (echt |voll |sehr |total |richtig |super ?)?(lecker|gut|fein|koestlich)( heute)?$/.test(
			rs
		) ||
		/^(das |es )?hat (mir |uns )?(echt |voll |sehr |total |richtig |super ?)?(gut |lecker )?geschmeckt$/.test(
			rs
		) ||
		/^(lecker|sehr lecker|super lecker|mega lecker|voll lecker)$/.test(rs)
	)
		return result({ kind: 'meal.rate', rating: 1 });
	// ── P10 Kochassistent: „weiter“, „zurück“, „Schritt nochmal“, „Ich helfe“ ─
	if (
		/^((okay|ok|und|dann|gut|fertig) )?(weiter|weiter bitte|naechster|naechster schritt|naechsten schritt|der naechste schritt)$/.test(
			s
		) ||
		(has('schritt') && has('weiter', 'naechste', 'naechster', 'naechsten'))
	)
		return result({ kind: 'cook.step', delta: 1 });
	if (
		/^(zurueck|einen schritt zurueck|schritt zurueck|vorheriger schritt|der vorherige schritt)$/.test(
			s
		)
	)
		return result({ kind: 'cook.step', delta: -1 });
	if (
		has('schritt') &&
		has('nochmal', 'noch', 'wiederholen', 'wiederhol', 'welcher', 'vorlesen', 'lies')
	)
		return result({ kind: 'cook.step', delta: 0 });
	if (
		/(^| )(ich helfe( dir| euch)?|ich helf( dir)?|hilft( dir)?|ich pass(e)? auf|erwachsener ist da)$/.test(
			s
		)
	)
		return result({ kind: 'cook.approve' });
	if (
		/^(kochen beenden|kochmodus (aus|beenden)|koch modus (aus|beenden)|fertig mit kochen|kochen ist fertig)$/.test(
			s
		)
	)
		return result({ kind: 'cook.end' });
	if (
		/^(wie bitte|was|hae|nochmal|noch mal|noch einmal)$/.test(s) ||
		/(was hast du (gerade )?gesagt|sag (das )?(bitte )?(noch ?mal|noch einmal)|wiederhol)/.test(s)
	)
		return result({ kind: 'repeat' });
	// „Ich schlage vor …“ – wie beim Ausrichten: was folgt, ist kein Befehl
	const proposal = parseProposalSpeech(withoutLead(text, tokenize(text).length - all.length));
	if (proposal) return result({ kind: 'proposal', text: proposal });
	// „Sag Papa, dass …“ – vor allem anderen: was drinsteht, ist kein Befehl
	const tell = parseTell(w, all, mentions);
	if (tell) return result(tell);
	if (
		/(wochenbriefing|wochenueberblick|wochenvorschau|wochenausblick)/.test(s) ||
		(/(was steht|was ist|was geht|was passiert) .*woche/.test(s) &&
			!has('kochen', 'essen', 'koche', 'faellig', 'frist', 'fristen')) ||
		/^wie (wird|sieht) (die|unsere|diese|naechste|die naechste) woche/.test(s)
	)
		return result({
			kind: 'week.brief',
			next: has('naechste', 'naechsten', 'kommende', 'kommenden')
		});
	// Haushaltsbuch: Rechnung bezahlt, offene Rechnungen, Budget, „Rewe 34,20“
	const billWord = w.some((x) => x.endsWith('rechnung') || x.endsWith('rechnungen'));
	if (
		billWord &&
		w.some(
			(x) => x.startsWith('bezahl') || x === 'gezahlt' || x === 'ueberwiesen' || x === 'beglichen'
		)
	) {
		const query = all
			.filter((t) => !BILL_FILLER.has(t.norm) && !/^(bezahl|\d)/.test(t.norm))
			.map((t) => t.raw.replace(/-?rechnung(en)?$/i, ''))
			.filter(Boolean)
			.join(' ');
		return result({ kind: 'bill.paid', query });
	}
	if (billWord && has('offen', 'offene', 'welche', 'faellig', 'unbezahlt', 'unbezahlte'))
		return result({ kind: 'bills.open' });
	if (
		has('budget', 'haushaltsbuch', 'haushaltskasse', 'haushaltsgeld') ||
		(has('ausgegeben') && has('wie', 'wieviel', 'was', 'viel'))
	)
		return result({ kind: 'budget.query' });
	if (!mentions.length) {
		const spent = parseSpending(withoutLead(text, tokenize(text).length - all.length));
		if (spent) return result({ kind: 'expense.add', store: spent.store, cents: spent.cents });
	}
	// Reste, Angebrochenes, Grundvorrat
	if (
		(has('reste') && has('welche', 'was', 'haben', 'gibt') && w.length <= 6 && !has('von')) ||
		/^(was|welche) (ist|sind|haben wir) (noch )?(uebrig|angebrochen|offen im kuehlschrank)$/.test(s)
	)
		return result({ kind: 'stock.query' });
	if (!mentions.length) {
		const plain = withoutLead(text, tokenize(text).length - all.length);
		const stock = parseStockSpeech(plain);
		if (stock) return result({ kind: 'stock.add', stock: stock.kind, name: stock.name });
		const level = parseStapleLevel(plain);
		if (level) return result({ kind: 'staple.level', name: level.name, level: level.level });
		const count = parseStapleCount(plain);
		if (count) return result({ kind: 'staple.count', name: count.name, count: count.count });
	}
	// „Reicht das Essen bis zur nächsten Lieferung?“, „Liefert Picnic an Weihnachten?“
	if (
		w.some((x) => x.startsWith('liefer')) &&
		(has('reicht', 'reichen', 'genug', 'auskommen') ||
			has('feiertag', 'feiertagen', 'feiertage', 'weihnachten', 'ostern', 'silvester', 'neujahr'))
	)
		return result({ kind: 'picnic.enough' });
	// „Was ist im Picnic-Korb?“, „Wie viel fehlt bis zum Mindestbestellwert?“
	if (
		(has('picnic') &&
			has('korb', 'warenkorb') &&
			has('was', 'wie', 'wieviel', 'zeig', 'lies', 'liegt', 'drin', 'inhalt')) ||
		w.some((x) => x.startsWith('mindestbestell'))
	)
		return result({ kind: 'picnic.cart' });
	if (
		has('picnic') &&
		(has('korb', 'warenkorb', 'bestellen', 'bestell', 'bestelle') ||
			w.some((x) => x.startsWith('fuell')))
	)
		return result({ kind: 'picnic.fill' });
	const add = parseEventAdd(w, all, mentions, ctx.today, speakerId);
	if (add) return result(add);
	// Datenschutz: „Was speicherst du?“, „Was nimmst du auf?“, „Filmst du mich?“
	if (
		/(was|welche daten) (speicherst|nimmst|sammelst|merkst) du|speicherst du (bilder|fotos|videos|aufnahmen|was|etwas)|nimmst du (mich |uns )?auf|filmst du|hoerst du (immer|staendig|die ganze zeit)|was weisst du ueber (mich|uns)/.test(
			s
		)
	)
		return result({ kind: 'privacy' });
	// „Das war Ben“ / „Das war nicht ich, das war Lina“
	if (mentions.length && /^(nein )?(das war (nicht ich|ich nicht) )?das war [a-z]/.test(s)) {
		const last = mentions[mentions.length - 1];
		if (last.idx + last.len === w.length) {
			return { ...result({ kind: 'speaker.fix', memberId: last.id }), speakerId: null };
		}
	}
	// Kamera und Mikro: „Kamera aus“, „Kamera für zwei Stunden aus“, „Kamera an“
	if (
		has('kamera', 'mikro', 'mikrofon') &&
		has('aus', 'ausschalten', 'abschalten', 'an', 'einschalten')
	) {
		const off = has('aus', 'ausschalten', 'abschalten');
		const hourAt = w.findIndex((x) => x === 'stunde' || x === 'stunden');
		const hours = hourAt > 0 ? (SMALL_NUMBERS[w[hourAt - 1]] ?? Number(w[hourAt - 1])) : 1;
		return result({ kind: 'camera', off, minutes: off ? Math.round((hours || 1) * 60) : 0 });
	}
	// Besuch und Party
	{
		const party = has('party', 'partymodus', 'feier', 'fete');
		const visitors = has('besuch', 'gaeste', 'besuchsmodus', 'gaestemodus') && !has('oma', 'opa');
		if (party || visitors) {
			const off =
				has('vorbei', 'ende', 'beendet', 'weg', 'gegangen', 'aus', 'fertig', 'beenden') &&
				!has('bis');
			const hourAt = w.findIndex((x) => x === 'stunde' || x === 'stunden');
			const hours =
				hourAt > 0 ? (SMALL_NUMBERS[w[hourAt - 1]] ?? (Number(w[hourAt - 1]) || null)) : null;
			const bis = w.indexOf('bis');
			let time: string | null = null;
			if (bis >= 0) {
				const h = Number(w[bis + 1]) || SMALL_NUMBERS[w[bis + 1]];
				const m = w[bis + 2] === 'uhr' ? Number(w[bis + 3]) || 0 : 0;
				if (h >= 0 && h <= 24)
					time = `${String(h % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
			}
			if (
				party ||
				off ||
				hours !== null ||
				time !== null ||
				has('haben', 'kommt', 'kommen', 'ist', 'sind', 'da', 'modus', 'an', 'besuchsmodus')
			) {
				return result({
					kind: 'company',
					mode: party ? 'party' : 'visitors',
					on: !off,
					time,
					hours
				});
			}
		}
	}
	if (
		has('hilfe') ||
		hasPhrase(w, 'was kannst du') ||
		hasPhrase(w, 'was kann ich') ||
		hasPhrase(w, 'was weisst du')
	)
		return result({ kind: 'help' });

	// „Putzmodus“, „Ich will den Bildschirm abwischen“ – nicht „Zähne putzen“
	if (
		has('putzmodus', 'wischmodus') ||
		(has('bildschirm', 'tablet', 'display') &&
			has('putzen', 'abwischen', 'wischen', 'sauber', 'saubermachen'))
	)
		return result({ kind: 'clean' });
	// Regelbuch: „Neue Regel: …“, „Ab jetzt gilt: …“
	const ruleStart = [
		['neue', 'regel'],
		['neue', 'familienregel'],
		['ab', 'jetzt', 'gilt'],
		['ab', 'sofort', 'gilt']
	].find((p) => p.every((x, i) => w[i] === x));
	if (ruleStart) {
		const text = all
			.slice(ruleStart.length)
			.map((t) => t.raw)
			.join(' ')
			.replace(/^[\s:,-]*(dass\s+)?/i, '')
			.trim();
		if (text.length >= 3) return result({ kind: 'rule.add', text: text.slice(0, 300) });
	}
	// ── P21b: Schulakte – „Notiz für Linas Schulakte: …“, „Was steht in Bens Schulakte?“ ─
	{
		const si = w.findIndex((x) => /^schulakten?$/.test(x));
		if (si >= 0) {
			const kid = mentions.filter((m) => m.idx < si).at(-1)?.id ?? mentions[0]?.id ?? null;
			const rest = all
				.slice(si + 1)
				.map((t) => t.raw)
				.join(' ')
				.replace(/^[\s:,.-]*/, '')
				.trim();
			const before = w.slice(0, si);
			const asks =
				['was', 'steht', 'lies', 'zeig', 'vorlesen'].some((x) => before.includes(x)) &&
				!['notiz', 'notiere', 'schreib'].some((x) => before.includes(x));
			if (asks || !rest) return result({ kind: 'school.read', memberId: kid });
			return result({ kind: 'school.note', memberId: kid, text: rest.slice(0, 600) });
		}
	}
	// ── P21b: Termine vorbereiten – „Frage für den Elternabend: …“, „Lies die Fragen vor“ ─
	{
		const qi = w.findIndex((x) => x === 'frage' || x === 'fragen');
		const PREPOSITION = new Set(['fuer', 'beim', 'zum', 'zur', 'vom']);
		const pi = qi >= 0 ? w.findIndex((x, i) => i > qi && PREPOSITION.has(x)) : -1;
		if (pi >= 0) {
			const SKIP = new Set([
				'den',
				'die',
				'das',
				'dem',
				'der',
				'naechsten',
				'naechste',
				'morgigen'
			]);
			let i = pi + 1;
			while (i < w.length - 1 && SKIP.has(w[i])) i++;
			const query = all[i]?.raw ?? '';
			const rest = all
				.slice(i + 1)
				.map((t) => t.raw)
				.join(' ')
				.replace(/^[\s:,.-]*/, '')
				.trim();
			const before = w.slice(0, pi);
			const reads =
				before.some((x) => ['welche', 'lies', 'lese', 'vorlesen', 'haben', 'gibt'].includes(x)) ||
				/^(bitte )?(vor|vorlesen)?$/i.test(rest);
			if (reads) return result({ kind: 'prep.read', query });
			if (rest.split(/\s+/).length >= 2) return result({ kind: 'prep.ask', query, question: rest });
		}
	}
	// ── P20c: Haustiere – „Bello ist gefüttert“, „Hat jemand Bello gefüttert?“ ─
	{
		const PET_VERBS: [string[], string][] = [
			[['gefuettert', 'fuettern', 'futter', 'gefressen'], 'Füttern'],
			[['gassi', 'ausgefuehrt', 'rausgelassen', 'draussen', 'spazieren'], 'Gassi'],
			[['katzenklo', 'klo', 'streu'], 'Katzenklo'],
			[['wasser'], 'Wasser']
		];
		const verb = PET_VERBS.find(([words]) => words.some((x) => w.includes(x)));
		const pet = (ctx.pets ?? []).find((p) => findName(all, p.name) >= 0);
		const askPet =
			has('hat', 'wurde', 'wer', 'schon', 'ist') &&
			(has('schon', 'jemand', 'wer', 'wurde') || text.trim().endsWith('?'));
		if (verb && pet && askPet && !has('ich', 'wir')) {
			return result({ kind: 'pet.query', petId: pet.id });
		}
		if (verb && pet) return result({ kind: 'pet.done', petId: pet.id, task: verb[1] });
		if (verb && (ctx.pets ?? []).length && askPet && has('tiere', 'tier', 'hund', 'katze')) {
			return result({ kind: 'pet.query', petId: null });
		}
	}
	// ── P20: Hausapotheke und „Darf … wieder in die Schule?“ ────────────────
	if (
		has('wieder') &&
		has('darf', 'duerfen', 'kann', 'koennen') &&
		has('schule', 'kita', 'kindergarten', 'hort', 'krippe')
	) {
		return result({ kind: 'back.school', memberId: mentions[0]?.id ?? null });
	}
	{
		const ask =
			/^(haben wir|habt ihr|ist|sind|gibt es) (noch |eigentlich |ueberhaupt )*(ein |eine |einen |etwas |welche[ns]? )?(.+?)( da| im haus| zu hause| im schrank| in der hausapotheke)?$/.exec(
				s
			);
		const cabinetWord =
			/hausapotheke|fieber|zaepfchen|pflaster|thermometer|nasenspray|elektrolyt|wundspray|schmerzmittel|hustensaft|ibuprofen|paracetamol|globuli|kuehlpack|verband/;
		if (ask && ask[4].length >= 3) {
			// Wie gesprochen (mit Umlauten): die Wörter nach dem Fragebeginn
			const start = [ask[1], ask[2], ask[3]].join(' ').split(' ').filter(Boolean).length;
			const query = all
				.slice(start, start + ask[4].trim().split(' ').length)
				.map((t) => t.raw)
				.join(' ');
			const known = (ctx.cabinet ?? []).some((c) => titleScore(c.name, all) >= 1);
			if (known || cabinetWord.test(ask[4])) return result({ kind: 'cabinet.query', query });
		}
		if (has('hausapotheke') && has('was', 'welche', 'abgelaufen', 'leer')) {
			return result({ kind: 'cabinet.query', query: '' });
		}
	}
	// ── P2: Abfragen ───────────────────────────────────────────────────────
	// „Wann hatte Lina zuletzt Ibuprofen?“ – vor Gesundheit (die Fragen dort nicht beantwortet)
	if (has('wann') && has('zuletzt', 'letzte', 'letztes', 'letzten', 'letztmals')) {
		const med = (ctx.meds ?? [])
			.map((m) => ({ name: m.name, score: titleScore(m.name, all) }))
			.filter((m) => m.score >= 1)
			.sort((a, b) => b.name.length - a.name.length)[0];
		if (med || has('medizin', 'medikament', 'medikamente', 'tablette', 'saft', 'tropfen')) {
			return {
				...result({
					kind: 'dose.last',
					name: med?.name ?? null,
					memberId: mentions[0]?.id ?? null
				}),
				speakerId: null
			};
		}
	}
	if (
		has('verpasst', 'verpassen') ||
		hasPhrase(w, 'was gibts neues') ||
		hasPhrase(w, 'was gibt es neues')
	)
		return result({ kind: 'missed' });
	if (
		has('frist', 'fristen', 'deadline', 'deadlines', 'abgabetermin') ||
		(has('was') && has('faellig'))
	)
		return result({ kind: 'deadlines' });
	// ── P21c: Übe-Modus – „Ich übe jetzt Klavier“, „Fertig mit Üben“, „Wie viel hat Ben geübt?“ ─
	const PRACTICE = ['ueben', 'uebe', 'uebt', 'uebemodus', 'geuebt', 'ueberei'];
	if (has(...PRACTICE)) {
		const other = (mentions.find((m) => m.id !== speakerId) ?? mentions[0])?.id ?? null;
		if (has('fertig', 'vorbei', 'aufhoeren', 'genug', 'beenden', 'stopp', 'stop', 'schluss'))
			return result({ kind: 'practice.stop' });
		if (has('wie', 'wieviel', 'viel', 'lange', 'oft') && has('geuebt', 'uebt', 'ueben'))
			return result({ kind: 'practice.query', memberId: other });
		if (
			!has('geuebt') &&
			has('jetzt', 'gleich', 'los', 'ich', 'starte', 'start', 'uebemodus', 'will', 'moechte')
		)
			return result({ kind: 'practice.start', memberId: other });
	}
	// ── P21c: Kleidergrößen – „Ben hat jetzt Schuhgröße 32“, „Welche Größe hat Lina?“ ─
	const sizeKind = sizeKindIn(w);
	if (
		(sizeKind || has('groessen', 'kleidergroessen')) &&
		!has('kaufen', 'kauf', 'einkaufsliste', 'liste', 'bestellen', 'wetter')
	) {
		const child = (mentions.find((m) => m.id !== speakerId) ?? mentions[0])?.id ?? null;
		const value = sizeValueIn(w);
		const question = has('welche', 'welcher', 'welches', 'wie', 'was', 'wieviel');
		if (!question && sizeKind && value && child)
			return {
				...result({ kind: 'size.set', memberId: child, size: sizeKind, value }),
				speakerId: speakerId === child ? null : speakerId
			};
		if (question && (child || firstPerson))
			return result({
				kind: 'size.query',
				memberId: child,
				size: has('groessen', 'kleidergroessen') ? null : sizeKind
			});
	}
	// ── P21c: „Welche Kurse hat Ben?“, „Wann ist Training?“ ─
	if (
		has('kurs', 'kurse', 'kursen', 'verein', 'vereine', 'training', 'trainings') &&
		has('welche', 'welcher', 'wann', 'was', 'hat', 'haben')
	) {
		return {
			...result({ kind: 'course.query', memberId: mentions[0]?.id ?? null }),
			speakerId: null
		};
	}
	// ── P21c: früher Schluss – „Ben hat heute um halb zwölf aus“, „Lina hat morgen um 12 Schluss“ ─
	if (
		mentions.length &&
		has('aus', 'schluss', 'unterrichtsschluss', 'schulschluss') &&
		has('hat', 'haben', 'ist') &&
		!has('licht', 'fernseher', 'musik', 'radio', 'tablet', 'handy', 'ausschalten', 'ausmachen')
	) {
		for (let i = 0; i < w.length; i++) {
			const at = w[i] === 'um' ? i + 1 : w[i] === 'halb' || w[i] === 'viertel' ? i : -1;
			const c = at >= 0 ? spokenClock(w, at) : null;
			if (!c || c.h > 23) continue;
			const h = c.h < 7 ? c.h + 12 : c.h;
			// „Ich bin Mama. Ben hat …“: das Kind ist der andere Name; „Ben hat …“ spricht nicht Ben
			const child = (mentions.find((m) => m.id !== speakerId) ?? mentions[0]).id;
			return {
				...result({
					kind: 'escort.early',
					day: mentionedDay(w, ctx.today) ?? 0,
					memberId: child,
					time: `${String(h).padStart(2, '0')}:${String(c.m).padStart(2, '0')}`
				}),
				speakerId: speakerId === child ? null : speakerId
			};
		}
	}
	{
		const escort = has('holt', 'abholen', 'abgeholt', 'holen')
			? ('pick' as const)
			: has('bringt', 'bringen', 'gebracht')
				? ('bring' as const)
				: null;
		const day = mentionedDay(w, ctx.today) ?? 0;
		const memberId = mentions[0]?.id ?? null;
		// „Ich kann heute nicht abholen“, „Ich schaffe es morgen nicht, Ben zu bringen“
		if (escort && has('nicht') && has('kann', 'koennen', 'schaffe', 'schaff', 'schaffen'))
			return {
				...result({ kind: 'escort.cant', day, escort, memberId }),
				speakerId: firstPerson ? speakerId : null
			};
		if (escort && w[0] === 'wer')
			return { ...result({ kind: 'escort.query', day, escort, memberId }), speakerId: null };
	}
	if (
		has('bus', 'bahn', 'tram', 'strassenbahn', 'zug', 'sbahn', 'ubahn', 'abfahrt', 'abfahrten') &&
		has(
			'wann',
			'naechste',
			'naechster',
			'naechsten',
			'faehrt',
			'fahren',
			'kommt',
			'abfahrt',
			'abfahrten'
		)
	)
		return result({ kind: 'departures' });
	if (
		has('stundenplan', 'faecher', 'unterricht', 'schulstunden') ||
		(has('stunden') && has('welche', 'viele', 'wieviele') && has('hat', 'habe', 'haben', 'hab')) ||
		(has('schule') && has('aus', 'schluss', 'vorbei') && has('wann'))
	) {
		return {
			...result({
				kind: 'schedule',
				day: mentionedDay(w, ctx.today) ?? 0,
				memberId: mentions[0]?.id ?? null
			}),
			speakerId: firstPerson ? speakerId : null
		};
	}
	// Fieber, Beschwerden, Medizin – vor Strichliste („hat Ibuprofen bekommen“) und „krank“
	const health = mentions.length > 0 || has('ich') ? parseHealth(all, w, ctx.meds ?? []) : null;
	if (health) return result(health);
	// Strichliste: „Ben hatte ein Eis“, „Lina hat einen Lolli gegessen“ – der Name ist hier nicht der Sprecher
	const first = mentions[0];
	if (first && first.idx === 0) {
		const verb = w[first.len];
		const rest = all.slice(first.len + 1).map((t) => t.raw);
		const participle = /^(gegessen|gehabt|bekommen|geschaut|geguckt|getrunken)$/i;
		if (
			rest.length &&
			(verb === 'hatte' || (verb === 'hat' && participle.test(rest[rest.length - 1] ?? '')))
		) {
			const label = tallyLabel(rest.join(' '));
			if (label)
				return { ...result({ kind: 'tally', memberId: first.id, label }), speakerId: null };
		}
	}
	// Ausschlafen und später ins Bett – auch als Frage eines Kindes („Darf ich morgen bis 9 schlafen?“)
	const exception = parseTimeException(w, ctx.today);
	if (exception) return { ...result(exception), speakerId: firstPerson ? speakerId : null };
	// „Was muss ich morgen mitnehmen?“, „Was braucht Lina heute für die Schule?“
	if (
		w[0] === 'was' &&
		(has('mitnehmen', 'mitbringen', 'einpacken', 'packen', 'einstecken', 'dabeihaben') ||
			w[w.length - 1] === 'mit') &&
		has('muss', 'muessen', 'brauche', 'braucht', 'brauchen', 'soll', 'sollen')
	) {
		return { ...result({ kind: 'pack.query', day: mentionedDay(w, ctx.today) }), speakerId: null };
	}
	if (has('regel', 'regeln', 'familienregeln', 'familienregel', 'regelbuch') && !has('neue'))
		return result({ kind: 'rules', topic: guessTopic(all.map((t) => t.raw).join(' ')) });
	// Kerzen-Wächter: „Kerzen an“, „Die Kerzen sind aus“ (an/aus sind sonst Füllwörter)
	if (has('kerze', 'kerzen', 'kerzenwaechter', 'teelicht', 'teelichter', 'adventskranz')) {
		if (has('aus', 'ausgemacht', 'ausgepustet', 'ausgeblasen', 'geloescht', 'abschalten'))
			return result({ kind: 'command', id: 'candles.off', args: [] });
		if (
			has('an', 'angezuendet', 'anzuenden', 'brennen', 'brennt', 'einschalten') &&
			!has('noch', 'ob')
		)
			return result({ kind: 'command', id: 'candles.on', args: [] });
	}
	if (has('tuerchen', 'adventskalender')) return result({ kind: 'advent' });
	if (has('schatzsuche')) return result({ kind: 'hunt' });
	if (has('wichtel', 'wichteln', 'gewichtelt', 'wichtelpartner'))
		return result({ kind: 'wichtel' });
	if (has('geschenke', 'geschenk', 'geschenken') && has('fehlt', 'fehlen', 'besorgen', 'besorgt'))
		return result({ kind: 'gifts.missing' });
	{
		const word = has('mama', 'mami', 'mutti')
			? 'mama'
			: has('papa', 'papi', 'vati')
				? 'papa'
				: null;
		const who = mentions[0]?.id ?? null;
		const where = has('wo') && has('ist') && w.length <= 6;
		const when = has('wann') && has('kommt', 'kommen') && has('wieder', 'zurueck', 'heim', 'hause');
		if ((where || when) && (who || word)) {
			return { ...result({ kind: 'whereis', memberId: who, word }), speakerId: null };
		}
	}
	// „Ich habe einen schweren Tag“, „Heute war ein blöder Tag“, „Ich bin traurig“
	if (
		(has('tag') &&
			has(
				'schwerer',
				'schweren',
				'bloeder',
				'bloeden',
				'mieser',
				'miesen',
				'doofer',
				'doofen',
				'schlechter',
				'schlechten'
			)) ||
		(has('ich') && has('traurig')) ||
		(has('mir') &&
			has('geht') &&
			has('schlecht', 'mies', 'doof') &&
			!has('bauch', 'kopf', 'fieber'))
	)
		return result({ kind: 'hardDay' });
	// „Ich bin zu Hause“, „Bin wieder da“, „Ich bin daheim“
	if (
		w.length <= 6 &&
		has('bin') &&
		(has('daheim') ||
			(has('zu', 'zuhause') && has('hause', 'zuhause')) ||
			(has('wieder') && has('da')))
	)
		return result({ kind: 'arrived' });
	// Vor allem anderen: „Erzähl eine Geschichte über einen Hund mit Hunger“ ist kein Essen
	if (has('witz', 'witze', 'flachwitz') && !has('kein', 'keine')) return result({ kind: 'joke' });
	// Monatsrückblick: „Was hat Leo diesen Monat geschafft?“, „Monatsrückblick“
	if (
		has('monatsrueckblick') ||
		(has('monat') && has('geschafft', 'erreicht', 'rueckblick') && !has('wann', 'wie'))
	)
		return result({
			kind: 'milestones.month',
			memberId: mentions[0]?.id ?? null,
			last: has('letzten', 'letzte', 'vorigen', 'vergangenen')
		});
	// Übernachtungsplan: „Wo schläft Oma?“, „Wo schlafen Onkel Tom und Tante Eva?“
	{
		const m =
			/^wo (?:schlaeft|schlafen|pennt|uebernachtet|uebernachten) (?:denn |eigentlich |nochmal )?(?:die |der )?([a-z]+(?: [a-z]+)*)$/.exec(
				s
			);
		const first = m?.[1].split(' ')[0];
		if (m && first && !['ich', 'du', 'wir', 'ihr', 'man', 'heute', 'morgen'].includes(first))
			return result({ kind: 'sleepWhere', name: m[1] });
	}
	// Ideen-Glas: „Mir ist langweilig“, „Was kann ich machen?“, „Hast du eine Idee, was wir spielen?“
	if (
		has('langweilig', 'langeweile', 'ideenglas') ||
		/^was (kann|koennen|koennte|koennten|soll|sollen) (ich|wir) (jetzt |denn |noch )?(machen|spielen|tun)$/.test(
			s
		) ||
		/(hast du|weisst du) (noch )?(eine|ne|n) idee was (ich|wir) (machen|spielen|tun)/.test(s)
	)
		return result({ kind: 'boredom' });
	if (
		has('geschichte', 'gutenachtgeschichte', 'maerchen') &&
		has('erzaehl', 'erzaehle', 'erzaehlst', 'erzaehlen', 'lies', 'vorlesen', 'liest', 'ausdenken')
	) {
		const at = w.findIndex((x) => x === 'ueber' || x === 'von' || x === 'mit');
		const topic =
			at >= 0
				? all
						.slice(at + 1)
						.map((t) => t.raw)
						.join(' ')
						.slice(0, 80) || null
				: null;
		return result({ kind: 'story', topic });
	}

	const timer = parseTimer(all);
	if (timer) return result({ kind: 'timer', ...timer });
	const timerAsk = parseTimerAsk(all);
	if (timerAsk) return result(timerAsk);
	// „Wie viel Mehl?“, „Wie viele Eier brauche ich?“ – nur beim Kochen sinnvoll
	const amount = s.match(
		/^wie ?viele? ([a-z]+(?: [a-z]+)??)(?: (?:brauche ich|brauchen wir|kommt rein|kommen rein|nehme ich|nehmen wir|muss rein|muessen rein|noch|denn))?$/
	);
	if (
		amount &&
		!/^(uhr|punkte|geld|zeit|medienzeit|grad|tage|stunden|minuten|euro|leute|kinder)\b/.test(
			amount[1]
		)
	)
		return result({
			kind: 'cook.amount',
			item: all
				.slice(2)
				.map((t) => t.raw)
				.join(' ')
				.replace(
					/ (brauche ich|brauchen wir|kommt rein|kommen rein|nehme ich|nehmen wir|muss rein|müssen rein|noch|denn)$/i,
					''
				)
				.slice(0, 40)
		});

	// „Ben ist heute krank“, „Lina hat morgen frei“, „Ben ist wieder gesund“ (keine Fragen)
	// Nur mit Person („Ben“, „ich“, „wir“) oder Kita/Schule – „Noch drei Tage bis zum Urlaub“
	// ist ein Countdown
	const skip = mentions.length > 0 || has('ich') ? parseEventSkip(w, all, ctx.today) : null;
	if (skip) return result(skip);

	const absence =
		mentions.length > 0 || has('ich', 'wir', ...SCHOOL) ? parseAbsence(w, ctx.today) : null;
	if (absence) return result(absence);

	// „Ich geh gleich einkaufen“: dann will man wissen, was auf der Liste steht
	const markerIdx = all.findIndex((t) => isListWord(t.norm));
	if (/\b(geh|gehe|gehen|fahr|fahre|fahren)\b( \w+){0,3} einkaufen$/.test(s)) {
		return result({
			kind: 'shopping.read',
			listId: markerIdx >= 0 ? findListId(all, markerIdx, ctx.lists) : null
		});
	}

	// Seiten öffnen: „Zeig mir den Kalender“, oder nur „Kalender“
	const page = pageFrom(w);
	if (page && (has(...NAV_VERBS) || w.length <= 2)) return result({ kind: 'navigate', page });

	// Einkaufsliste lesen: „Was steht auf der Einkaufsliste?“, „Was müssen wir kaufen?“
	if (
		(hasPhrase(w, 'was steht') && markerIdx >= 0) ||
		/^was (muessen|sollen) wir (noch )?(ein)?kaufen$/.test(s) ||
		/^was brauchen wir( noch)?$/.test(s)
	) {
		return result({
			kind: 'shopping.read',
			listId: markerIdx >= 0 ? findListId(all, markerIdx, ctx.lists) : null
		});
	}

	// „Wie voll ist das Glas?“ (vor der Einkaufsliste: „Wie viele Punkte fehlen im Glas?“)
	if (
		has('familienglas', 'murmelglas') ||
		(has('glas') &&
			markerIdx < 0 &&
			!has('kauf', 'kaufe', 'kaufen', 'besorgen', 'schreib', 'schreibe') &&
			has('voll', 'punkte', 'murmeln', 'drin', 'familie'))
	)
		return result({ kind: 'jar' });

	// Einkaufsliste ergänzen
	const shopVerb = w.some((x) => SHOP_VERBS.has(x));
	if (
		(markerIdx >= 0 && (shopVerb || markerIdx > 0)) ||
		hasPhrase(w, 'wir brauchen') ||
		hasPhrase(w, 'brauchen wir') ||
		has('fehlt', 'fehlen') ||
		// „Kannst du Brot aufschreiben?“ – aber nicht „Was soll ich mitbringen?“
		(NOTE_VERBS.has(w[w.length - 1]) && w.length >= 2 && !QUESTION_WORDS.has(w[0]))
	) {
		const { items, listId } = extractShoppingItems(all, ctx.lists);
		if (items.length > 0) return result({ kind: 'shopping.add', items, listId });
	}
	// „Wir haben keine Milch mehr“ – aber nicht „Ich habe keine Lust mehr“
	const missing = !firstPerson && has('wir', 'gibt', 'ist', 'sind') ? extractMissing(all) : [];
	if (missing.length > 0) return result({ kind: 'shopping.add', items: missing, listId: null });

	if (
		hasPhrase(w, 'wie spaet') ||
		hasPhrase(w, 'wieviel uhr') ||
		hasPhrase(w, 'wie viel uhr') ||
		has('uhrzeit')
	)
		return result({ kind: 'time' });
	if (
		hasPhrase(w, 'welcher tag') ||
		hasPhrase(w, 'welches datum') ||
		hasPhrase(w, 'der wievielte') ||
		hasPhrase(w, 'welchen tag') ||
		(has('datum') && !has('geburtstag'))
	)
		return result({ kind: 'date' });

	// „Wer ist dran mit vorne sitzen?“, „Wer darf die Geschichte aussuchen?“
	const turnIds = matchTurns(all, ctx.turns ?? []);
	if (
		(has('wer') && has('dran', 'darf', 'duerfen', 'reihe')) ||
		hasPhrase(w, 'an der reihe') ||
		(has('wer') && turnIds.length === 1)
	) {
		if (turnIds.length === 1 || has('dran') || hasPhrase(w, 'an der reihe'))
			return result({ kind: 'turn', turnId: turnIds.length === 1 ? turnIds[0] : null });
	}
	// Aufgabe erledigt: „Ich habe Zähne geputzt“
	if (looksDone(all)) {
		const choreIds = matchChores(all, ctx.chores);
		if (choreIds.length > 0 || has('aufgabe', 'aufgaben'))
			return result({ kind: 'chores.done', choreIds });
	}
	if (
		(has('aufgaben', 'aufgabe', 'aemtchen') && !has('pool', 'aufgabenpool')) ||
		/was (muss|soll|darf) ich( heute| noch| jetzt)* (machen|tun|erledigen)/.test(s) ||
		/(hab|habe) ich (noch )?(was|etwas) zu tun/.test(s)
	)
		return result({ kind: 'chores.list' });
	if (
		has('medienzeit', 'bildschirmzeit', 'fernsehzeit', 'tabletzeit', 'zockzeit') ||
		/wie (lange|viel) darf ich (heute |diese woche )?(noch )?(fernsehen|zocken|tablet|computer|konsole|handy)/.test(
			s
		)
	)
		return result({ kind: 'media.query' });
	if (has('punkte', 'punktestand', 'sterne', 'sternchen')) return result({ kind: 'points' });

	// Countdowns: „Wie oft noch schlafen bis Weihnachten?“, „Wann hat Emma Geburtstag?“
	const askWhen =
		has('wann', 'lange', 'oft', 'tage') || hasPhrase(w, 'wie viele') || has('schlafen', 'bis');
	const holiday = HOLIDAYS.find((h) => h.words.some((x) => w.includes(x)));
	if (askWhen && (has('geburtstag', 'geburtstage') || holiday || has('schlafen'))) {
		if (has('geburtstag', 'geburtstage')) {
			const other = mentions.find((m) => m.id !== speakerId) ?? (firstPerson ? null : mentions[0]);
			return result({
				kind: 'countdown',
				target: { kind: 'birthday', memberId: other ? other.id : null }
			});
		}
		const special = ctx.specials
			.map((c) => ({ key: c.key, score: titleScore(c.title, all) }))
			.filter((c) => c.score >= 0.5)
			.sort((a, b) => b.score - a.score)[0];
		if (special)
			return result({ kind: 'countdown', target: { kind: 'special', key: special.key } });
		if (holiday)
			return result({ kind: 'countdown', target: { kind: 'holiday', title: holiday.title } });
		return result({ kind: 'countdown', target: { kind: 'next' } });
	}
	if (askWhen && has('bis')) {
		const special = ctx.specials
			.map((c) => ({ key: c.key, score: titleScore(c.title, all) }))
			.filter((c) => c.score >= 0.5)
			.sort((a, b) => b.score - a.score)[0];
		if (special)
			return result({ kind: 'countdown', target: { kind: 'special', key: special.key } });
	}

	// „Was sollen wir diese Woche kochen?“, „Hast du Essensvorschläge?“
	const food = has(
		'essen',
		'abendessen',
		'mittagessen',
		'kochen',
		'koche',
		'kocht',
		'gericht',
		'gerichte'
	);
	if (
		!has('wer') &&
		(has('essensvorschlag', 'essensvorschlaege', 'essensideen', 'kochideen', 'essensidee') ||
			(food &&
				(has('vorschlag', 'vorschlaege', 'vorschlagen', 'idee', 'ideen', 'sollen', 'soll') ||
					has('schlag', 'schlaegst') ||
					(has('woche') && has('kochen', 'koche', 'kocht')))))
	) {
		const named =
			has('heute', 'morgen', 'uebermorgen', 'wochenende') ||
			WEEKDAYS.some((d) => w.includes(d) || w.includes(`${d}s`));
		return result({
			kind: 'mealplan',
			day: named && !has('woche') ? dayOffset(w, ctx.today) : null
		});
	}

	if (
		has(
			'essen',
			'mittagessen',
			'abendessen',
			'abendbrot',
			'kochen',
			'koche',
			'kocht',
			'gekocht',
			'hunger'
		) ||
		(hasPhrase(w, 'gibt es') && has('mittag', 'abend', 'heute', 'morgen'))
	) {
		const slot: MealSlot | null = has('mittag', 'mittagessen', 'mittags')
			? 'lunch'
			: has('abend', 'abendessen', 'abendbrot', 'abends')
				? 'dinner'
				: null;
		return result({ kind: 'meal', day: dayOffset(w, ctx.today), slot });
	}

	if (
		has(
			'muell',
			'tonne',
			'muelltonne',
			'abfall',
			'muellabfuhr',
			'biotonne',
			'papiertonne',
			'restmuell',
			'sperrmuell',
			'altpapier',
			'wertstoffe'
		) ||
		hasPhrase(w, 'gelbe sack') ||
		hasPhrase(w, 'gelber sack') ||
		hasPhrase(w, 'gelben sack')
	) {
		const type = classifyWaste(text);
		return result({ kind: 'waste', type: type === 'other' ? null : type });
	}

	// Stundenvorhersage, Regen-Ende, Mähfenster und Unwetter – vor der allgemeinen Wetterfrage
	{
		const rainy = has('regnet', 'regen', 'regnen', 'nass', 'schauer', 'regnets');
		if (
			has('gewitter', 'unwetter', 'sturm', 'starkregen', 'gewittert') &&
			has('kommt', 'gibt', 'wird', 'zieht', 'droht', 'kommen') &&
			!has('morgen', 'uebermorgen')
		)
			return result({ kind: 'weather.storm' });
		if (has('wann') && rainy && has('auf', 'aufhoeren', 'aufhoert', 'vorbei', 'vorbei'))
			return result({ kind: 'weather.rain', stop: true });
		if (has('wann') && rainy && !has('auf', 'aufhoeren', 'aufhoert'))
			return result({ kind: 'weather.rain', stop: false });
		if (
			has('maehen', 'rasenmaehen', 'maehfenster') ||
			(has('wann') && has('trocken')) ||
			(has('waesche') && has('draussen', 'aufhaengen', 'raushaengen'))
		)
			return result({ kind: 'weather.dry' });
		const parts: DayPart[] = [
			'morgens',
			'vormittags',
			'mittags',
			'nachmittags',
			'abends',
			'nachts'
		];
		const partWord = (x: string): DayPart | null => {
			const m: Record<string, DayPart> = {
				morgen: 'morgens',
				vormittag: 'vormittags',
				mittag: 'mittags',
				nachmittag: 'nachmittags',
				abend: 'abends',
				nacht: 'nachts'
			};
			return (parts as string[]).includes(x) ? (x as DayPart) : (m[x] ?? null);
		};
		// „heute Morgen“ ist eine Tageszeit, „morgen“ allein ein Tag
		const idx = w.findIndex((x, i) => partWord(x) && (x !== 'morgen' || w[i - 1] === 'heute'));
		const part = idx >= 0 ? partWord(w[idx]) : null;
		const at = /\bum (\d{1,2})(?: uhr)?\b/.exec(s);
		const hour = at && Number(at[1]) <= 23 ? Number(at[1]) : null;
		if (rainy && (part || hour !== null)) {
			const tomorrow = w.some((x, i) => x === 'morgen' && w[i - 1] !== 'heute');
			return result({ kind: 'weather.when', day: tomorrow ? 1 : 0, part, hour });
		}
	}
	if (
		has(
			'wetter',
			'regnet',
			'regen',
			'schnee',
			'schneit',
			'sonne',
			'sonnig',
			'kalt',
			'warm',
			'grad',
			'temperatur',
			'jacke',
			'regenjacke',
			'muetze',
			'gewitter',
			'anziehen',
			'regenschirm',
			'schirm'
		)
	)
		return result({ kind: 'weather', day: mentionedDay(w, ctx.today) ?? 0 });

	if (
		has('termin', 'termine', 'kalender', 'plan', 'vor', 'los', 'an') &&
		(has('was', 'welche', 'welcher', 'haben', 'hab', 'habe', 'gibt') || has('termin', 'termine'))
	)
		return result({ kind: 'agenda', day: dayOffset(w, ctx.today) });
	if (/^was machen wir/.test(s)) return result({ kind: 'agenda', day: dayOffset(w, ctx.today) });

	// Wissensfragen: „Warum ist der Himmel blau?“, „Wie funktioniert ein Regenbogen?“
	if (KNOWLEDGE.test(s)) return result({ kind: 'ask', question: text.trim().slice(0, 300) });

	return result({ kind: 'unknown' });
}

/** Tag relativ zu heute in Worten: „heute“, „morgen“, „am Donnerstag“ */
const SICK = new Set(['krank', 'fieber', 'erkaeltet', 'krankgeschrieben', 'grippe', 'kotzt']);
const SCHOOL = new Set(['kita', 'kindergarten', 'schule', 'hort', 'krippe', 'tagesmutter']);
/** Fragen („Ist Ben krank?“) tragen nichts ein */
const ASKING = new Set([...QUESTION_WORDS, 'ist', 'hat', 'sind', 'haben', 'bin', 'hast', 'bist']);

const GOES = new Set(['geht', 'gehe', 'kommt', 'komme', 'faehrt', 'fahre', 'kann', 'will', 'darf']);
const TO = new Set(['zum', 'zur', 'ins', 'beim', 'bei', 'zu']);
const DAY_WORDS = new Set(['heute', 'morgen', 'uebermorgen']);

/**
 * Einzelner Termin fällt für eine Person aus: „Lina geht heute nicht zum Schwimmen“,
 * „Ben fällt morgen beim Fußball aus“ – oder doch wieder: „Lina geht doch zum Schwimmen“.
 * Schule und Kita sind ein ganzer Ausfall (siehe parseAbsence).
 */
function parseEventSkip(w: string[], all: Token[], today: string): VoiceIntent | null {
	if (w.length < 4 || ASKING.has(w[0]) || w.some((x) => SCHOOL.has(x))) return null;
	const go = w.findIndex((x) => GOES.has(x));
	const falls = w.indexOf('faellt');
	const not = w.indexOf('nicht');
	const back = go >= 0 && w[go + 1] === 'doch';
	const skip = (go >= 0 && not > go) || (falls >= 0 && w.at(-1) === 'aus');
	if (!skip && !back) return null;
	const start = Math.max(go, falls, not);
	const at = w.findIndex((x, i) => i > start && TO.has(x));
	if (at < 0) return null;
	const tail = all
		.slice(at + 1)
		.filter((t, i, list) => !(i === list.length - 1 && t.norm === 'aus'))
		.filter((t) => !DAY_WORDS.has(t.norm))
		.map((t) => t.raw.replace(/[.!?,]+$/, ''));
	const title = tail.join(' ').trim().slice(0, 60);
	if (!title) return null;
	return { kind: 'event.skip', title, day: mentionedDay(w, today) ?? 0, back: back && !skip };
}

/** Ausfall aus einem Satz – oder null */
const SYMPTOMS: Record<string, string> = {
	husten: 'Husten',
	hustet: 'Husten',
	schnupfen: 'Schnupfen',
	bauchweh: 'Bauchweh',
	bauchschmerzen: 'Bauchweh',
	kopfweh: 'Kopfweh',
	kopfschmerzen: 'Kopfweh',
	halsweh: 'Halsweh',
	halsschmerzen: 'Halsweh',
	ohrenweh: 'Ohrenweh',
	ohrenschmerzen: 'Ohrenweh',
	zahnweh: 'Zahnweh',
	zahnschmerzen: 'Zahnweh',
	durchfall: 'Durchfall',
	uebergeben: 'Erbrochen',
	erbrochen: 'Erbrochen',
	gebrochen: 'Erbrochen',
	gekotzt: 'Erbrochen',
	kotzt: 'Erbrochen',
	gespuckt: 'Erbrochen',
	spuckt: 'Erbrochen',
	ausschlag: 'Ausschlag',
	schwindelig: 'Schwindelig',
	schuettelfrost: 'Schüttelfrost'
};
const GIVEN = new Set(['bekommen', 'gegeben', 'genommen', 'eingenommen', 'gekriegt', 'geschluckt']);
const FEVER = new Set(['fieber', 'grad', 'temperatur', 'gemessen', 'fiebert']);

/** Temperatur aus „38,5“, „38 Komma 5“, „neununddreißig“ – in Zehntelgrad */
function spokenTemperature(w: string[]): number | null {
	for (let i = 0; i < w.length; i++) {
		const n = numberWord(w[i]);
		if (n === null || n < 34 || n > 43) continue;
		let at = i + 1;
		if (w[at] === 'komma' || w[at] === 'punkt') at++;
		const d = /^\d$/.test(w[at] ?? '') ? Number(w[at]) : (numberWord(w[at] ?? '') ?? -1);
		return n * 10 + (d >= 0 && d <= 9 ? d : 0);
	}
	return null;
}

function parseHealth(all: Token[], w: string[], meds: { name: string }[]): VoiceIntent | null {
	const has = (...words: string[]) => words.some((x) => w.includes(x));
	const asking = QUESTION_WORDS.has(w[0]) || ASKING.has(w[0]);
	if (
		// „Wann hatte Lina zuletzt Fiebersaft?“ bleibt eine Wissensfrage (Medikamentenplan)
		(asking && has('fieber', 'temperatur', 'beschwerden')) ||
		has('fieberverlauf', 'verlauf', 'fieberprotokoll')
	)
		return QUESTION_WORDS.has(w[0]) || has('fieberverlauf', 'verlauf', 'fieberprotokoll')
			? { kind: 'symptom.history' }
			: null;
	if (asking) return null;
	if (w.some((x) => GIVEN.has(x))) {
		const med = meds
			.map((m) => ({ name: m.name, score: titleScore(m.name, all) }))
			.filter((m) => m.score >= 1)
			.sort((a, b) => b.name.length - a.name.length)[0];
		if (med) return { kind: 'dose.give', name: med.name };
	}
	const temperature = w.some((x) => FEVER.has(x)) ? spokenTemperature(w) : null;
	const labels = [...new Set(w.map((x) => SYMPTOMS[x]).filter(Boolean))];
	if (temperature === null && (!labels.length || has('krank', 'urlaub', 'wieder'))) return null;
	return { kind: 'symptom', temperature, text: labels.join(', ') || null };
}

const SLEEP_IN = new Set(['schlafen', 'ausschlafen', 'liegenbleiben', 'liegen', 'pennen']);
const BED_WORDS = new Set(['bett', 'aufbleiben', 'schlafengehen', 'wachbleiben']);

/** Gesprochene Uhrzeit ab Position i: „9“, „9 30“, „9 uhr 30“, „halb 9“, „viertel nach 8“ */
export function spokenClock(w: string[], i: number): { h: number; m: number } | null {
	const n = (x: string | undefined) => (x === undefined ? null : numberWord(x));
	if (w[i] === 'halb' && n(w[i + 1]) !== null) return { h: n(w[i + 1])! - 1, m: 30 };
	if (w[i] === 'viertel' && w[i + 1] === 'nach' && n(w[i + 2]) !== null)
		return { h: n(w[i + 2])!, m: 15 };
	if (w[i] === 'viertel' && w[i + 1] === 'vor' && n(w[i + 2]) !== null)
		return { h: n(w[i + 2])! - 1, m: 45 };
	if (w[i] === 'dreiviertel' && n(w[i + 1]) !== null) return { h: n(w[i + 1])! - 1, m: 45 };
	const h = n(w[i]);
	if (h === null || h > 23) return null;
	const j = w[i + 1] === 'uhr' ? i + 2 : i + 1;
	const m = n(w[j]);
	return { h, m: m !== null && m < 60 ? m : 0 };
}

function parseTimeException(w: string[], today: string): VoiceIntent | null {
	const has = (...words: string[]) => words.some((x) => w.includes(x));
	const wake = w.some((x) => SLEEP_IN.has(x)) && has('bis');
	const bed = w.some((x) => BED_WORDS.has(x)) && has('um', 'bis');
	if (!wake && !bed) return null;
	if (
		!has(
			'darf',
			'duerfen',
			'kann',
			'geht',
			'gehen',
			'soll',
			'erst',
			'ausnahmsweise',
			'heute',
			'morgen'
		)
	)
		return null;
	const at = w.findIndex((x, i) => (x === 'bis' || x === 'um') && spokenClock(w, i + 1));
	if (at < 0) return null;
	const clock = spokenClock(w, at + 1)!;
	let h = clock.h;
	if (bed && !wake && h < 12) h += 12;
	if (wake && (h < 4 || h > 13)) return null;
	if (bed && !wake && (h < 17 || h > 23)) return null;
	const time = `${String(h).padStart(2, '0')}:${String(clock.m).padStart(2, '0')}`;
	const which = wake ? 'wake' : 'bed';
	const mentioned = mentionedDay(w, today);
	// Ausschlafen meint meistens morgen früh, später ins Bett meistens heute
	const day = mentioned ?? (which === 'wake' ? 1 : 0);
	return { kind: 'time.exception', which, time, day };
}

function parseAbsence(w: string[], today: string): VoiceIntent | null {
	if (w.length < 2 || ASKING.has(w[0])) return null;
	const has = (...words: string[]) => words.some((x) => w.includes(x));
	if (
		(has('wieder') && has('gesund', 'fit', 'da')) ||
		(has('wieder') && w.some((x) => SCHOOL.has(x)) && has('geht', 'gehen', 'kann', 'darf'))
	)
		return { kind: 'absence.end' };
	const school = w.some((x) => SCHOOL.has(x));
	const away = (hasPhrase(w, 'nicht in') || hasPhrase(w, 'nicht zur')) && school;
	let reason: AbsenceReason | null = null;
	if (w.some((x) => SICK.has(x))) reason = 'sick';
	else if (has('urlaub', 'verreist')) reason = 'vacation';
	else if (school && has('zu', 'geschlossen', 'schliesstag', 'streik', 'ausfall'))
		reason = 'closed';
	else if ((has('frei') && has('hat', 'haben')) || away) reason = 'off';
	if (!reason) return null;

	const at = w.indexOf('bis');
	const head = at >= 0 ? w.slice(0, at) : w;
	const from = mentionedDay(head, today) ?? 0;
	let to = from;
	if (at >= 0) {
		const tail = w.slice(at + 1);
		const ende = tail.includes('ende') && tail.includes('woche');
		const day = ende ? 4 - (isoWeekday(today) - 1) : (mentionedDay(tail, today) ?? from);
		to = day < from ? day + 7 : day;
	} else if (has('woche')) {
		// „die ganze Woche“, „diese Woche“: bis Freitag (am Wochenende: nächste Woche)
		const wd = isoWeekday(today);
		to = wd >= 6 ? 7 - wd + 5 : 5 - wd;
	} else {
		const n = w.findIndex((x, i) => (w[i + 1] === 'tage' || w[i + 1] === 'tagen') && numberWord(x));
		if (n >= 0) to = from + Math.min(60, numberWord(w[n])!) - 1;
	}
	return { kind: 'absence', reason, from, to: Math.max(from, to) };
}

export function dayWords(offset: number, today: string): string {
	if (offset === 0) return 'heute';
	if (offset === 1) return 'morgen';
	if (offset === 2) return 'übermorgen';
	const days = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
	return `am ${days[isoWeekday(addDays(today, offset)) - 1]}`;
}

const YES = new Set([
	'ja',
	'jo',
	'jap',
	'jep',
	'jawohl',
	'gerne',
	'gern',
	'klar',
	'genau',
	'okay',
	'ok',
	'bitte',
	'mach',
	'machs',
	'trag',
	'eintragen',
	'super',
	'gut',
	'prima'
]);
const NO = new Set([
	'nein',
	'nee',
	'ne',
	'noe',
	'nicht',
	'nichts',
	'lieber',
	'abbrechen',
	'stopp',
	'stop'
]);

/** Antwort auf eine Ja/Nein-Rückfrage: „Ja, gerne“ → yes, „Nein danke“ → no, sonst null */
export function yesNo(text: string): 'yes' | 'no' | null {
	const w = tokenize(text).map((t) => t.norm);
	if (!w.length || w.length > 8) return null;
	if (w.some((x) => NO.has(x))) return 'no';
	if (w.some((x) => YES.has(x))) return 'yes';
	return null;
}

type Mention = { id: string; idx: number; len: number };
const TELL_VERBS = new Set([
	'sag',
	'sage',
	'richte',
	'richt',
	'schick',
	'schicke',
	'schreib',
	'schreibe'
]);
const TELL_FILL = new Set([
	'bitte',
	'mal',
	'aus',
	'eine',
	'ne',
	'nachricht',
	'bescheid',
	'dass',
	'das',
	'folgendes'
]);

/** „Sag Papa, dass ich später komme“, „Richte Oma aus: danke für den Kuchen“ */
function parseTell(w: string[], all: Token[], mentions: Mention[]): VoiceIntent | null {
	let i = 0;
	if (w[0] === 'bitte') i++;
	if (!TELL_VERBS.has(w[i])) {
		if (!(w[i] === 'nachricht' && w[i + 1] === 'an')) return null;
		i++;
	}
	const m = mentions.find((x) => x.idx > i && x.idx <= i + 3);
	if (!m || w.slice(i + 1, m.idx).some((x) => !TELL_FILL.has(x) && x !== 'an')) return null;
	let j = m.idx + m.len;
	while (j < all.length && TELL_FILL.has(all[j].norm)) j++;
	// „richte … aus“ am Ende
	const tail = all.slice(j);
	if (w[i] === 'richte' || w[i] === 'richt') {
		if (tail.at(-1)?.norm === 'aus') tail.pop();
	}
	const text = tail
		.map((t, k) => t.raw + (t.comma && k < tail.length - 1 ? ',' : ''))
		.join(' ')
		.trim()
		.slice(0, 300);
	return { kind: 'tell', memberId: m.id, text: text ? text[0].toUpperCase() + text.slice(1) : '' };
}

const ADD_DROP = new Set([
	'trag',
	'trage',
	'ein',
	'eintragen',
	'neuer',
	'neuen',
	'neues',
	'termin',
	'termine',
	'anlegen',
	'leg',
	'lege',
	'an',
	'am',
	'um',
	'uhr',
	'fuer',
	'mit',
	'und',
	'bitte',
	'mal',
	'kalender',
	'den',
	'in',
	'im',
	'ins',
	'einen',
	'mach',
	'mache',
	'heute',
	'morgen',
	'uebermorgen',
	'naechsten',
	'naechste',
	'diesen',
	'diese',
	'kommenden',
	'kommende',
	'ist',
	'gibt',
	'es',
	'wir',
	'haben',
	'hat',
	'eintrag',
	'nachmittags',
	'vormittags',
	'abends',
	'morgens',
	'frueh'
]);

/** „Trag Freitag um 15 Uhr Zahnarzt für Lina ein“, „Neuer Termin: Montag 9 Uhr Elternabend“ */
function parseEventAdd(
	w: string[],
	all: Token[],
	mentions: Mention[],
	today: string,
	speakerId: string | null
): VoiceIntent | null {
	if (w.some((x) => x === 'liste' || x === 'einkaufsliste' || x.endsWith('liste'))) return null;
	const day = mentionedDay(w, today);
	const termin = has(w, 'termin', 'termine');
	const verb =
		has(w, 'eintragen', 'anlegen', 'neuer', 'neuen') ||
		((w[0] === 'trag' || w[0] === 'trage') && w.at(-1) === 'ein');
	if (!verb || (!termin && day === null)) return null;
	// Uhrzeit
	let time: string | null = null;
	const used = new Set<number>();
	for (let i = 0; i < w.length; i++) {
		const isClock = w[i] === 'um' || w[i + 1] === 'uhr' || w[i] === 'halb' || w[i] === 'viertel';
		if (!isClock) continue;
		const at = w[i] === 'um' ? i + 1 : i;
		const c = spokenClock(w, at);
		if (!c || c.h > 23) continue;
		let h = c.h;
		if (h < 7 && !has(w, 'morgens', 'frueh', 'nachts')) h += 12;
		time = `${String(h).padStart(2, '0')}:${String(c.m).padStart(2, '0')}`;
		const span = w[at] === 'halb' || w[at] === 'dreiviertel' ? 2 : w[at] === 'viertel' ? 3 : 1;
		for (let k = i; k < at + span; k++) used.add(k);
		if (w[at + span] === 'uhr') used.add(at + span);
		const m = w[at + span] === 'uhr' ? at + span + 1 : at + span;
		if (c.m && numberWord(w[m] ?? '') === c.m) used.add(m);
		break;
	}
	const named = mentions.filter((m) => m.id !== speakerId || m.idx > 1);
	const covered = (i: number) => named.some((m) => i >= m.idx && i < m.idx + m.len);
	const title = all
		.filter((t, i) => !used.has(i) && !covered(i))
		.filter(
			(t) => !ADD_DROP.has(t.norm) && !WEEKDAYS.some((d) => t.norm === d || t.norm === `${d}s`)
		)
		.map((t) => t.raw)
		.join(' ')
		.trim()
		.slice(0, 80);
	return {
		kind: 'event.add',
		day: day ?? 0,
		time,
		title: title ? title[0].toUpperCase() + title.slice(1) : '',
		memberIds: [...new Set(named.map((m) => m.id))]
	};
}

function has(w: string[], ...words: string[]) {
	return words.some((x) => w.includes(x));
}
