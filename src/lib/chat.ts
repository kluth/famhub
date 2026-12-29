/**
 * Klassenchat auswerten (P21): Text aus WhatsApp, Signal & Co. → Vorschläge wie beim
 * Elternbrief (Termin, Mitbringsel, Geld, Frist, früher Schluss, Einkauf). Offline mit
 * Regeln; mit KI-Schlüssel liest Claude den Text stattdessen. Die Antwort hat dieselbe
 * Form wie Claudes, damit `parseLetterAnswer` beides gleich streng prüft.
 */
import { addDays, isoWeekday } from '#lib/chores/schedule.js';
import { fold } from '#lib/voice/text.js';

/** Kleinschreibung und Umlaute ausgeschrieben – Satzzeichen bleiben (anders als fold) */
function low(text: string): string {
	return text
		.toLocaleLowerCase('de-DE')
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss');
}

export type ChatMessage = { day: string; sender: string | null; text: string };

/** Höchstens so viel Text wird ausgewertet */
export const MAX_CHAT = 6000;

// „12.03.27, 14:05 - Name: Text“ (Android) und „[12.03.27, 14:05:33] Name: Text“ (iPhone)
const PREFIX =
	/^\[?(\d{1,2})\.(\d{1,2})\.(\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::\d{2})?\]?\s*(?:-\s*)?([^:]{1,40}):\s*(.*)$/;

function isoOf(y: number, m: number, d: number): string | null {
	if (m < 1 || m > 12 || d < 1 || d > 31) return null;
	const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
	const t = new Date(`${iso}T00:00:00Z`);
	return t.toISOString().slice(0, 10) === iso ? iso : null;
}

const SHORT = /^(\p{Lu}[\p{L}.-]*(?: \p{Lu}[\p{L}.-]*){0,2}):\s+(.+)$/u;

/** Chatverlauf in Nachrichten zerlegen; Zeilen ohne Kopf gehören zur vorigen Nachricht */
export function splitChat(text: string, today: string): ChatMessage[] {
	const out: ChatMessage[] = [];
	for (const line of text.slice(0, MAX_CHAT).split(/\r?\n/)) {
		const m = PREFIX.exec(line.replace(/[\u200e\u200f]/g, '').trim());
		if (m) {
			const year = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
			const day = isoOf(year, Number(m[2]), Number(m[1])) ?? today;
			out.push({ day, sender: m[6].trim(), text: m[7].trim() });
		} else if (SHORT.test(line.trim())) {
			// Kopiert ohne Datum: „Frau Klein: Text“
			const [, sender, rest] = SHORT.exec(line.trim()) ?? [];
			out.push({ day: out.at(-1)?.day ?? today, sender, text: rest });
		} else if (
			line.trim() &&
			!/^<[^>]*(medien|media|ausgeschlossen|omitted)[^>]*>$/i.test(line.trim())
		) {
			if (out.length) out[out.length - 1].text += `\n${line.trim()}`;
			else out.push({ day: today, sender: null, text: line.trim() });
		}
	}
	return out.filter((m) => m.text && !/^<(medien|media).*>$/i.test(m.text));
}

const MONTHS = [
	'januar',
	'februar',
	'maerz',
	'april',
	'mai',
	'juni',
	'juli',
	'august',
	'september',
	'oktober',
	'november',
	'dezember'
];
const WEEKDAYS = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag'];

/** Erstes Datum im Satz (bezogen auf `ref`, den Tag der Nachricht) – oder null */
export function chatDate(sentence: string, ref: string): string | null {
	const s = low(sentence);
	const num = /\b(\d{1,2})\.\s?(\d{1,2})\.(\d{2,4})?(?!\d)/.exec(s);
	if (num) {
		const d = Number(num[1]);
		const mo = Number(num[2]);
		if (num[3]) {
			const y = Number(num[3]) < 100 ? 2000 + Number(num[3]) : Number(num[3]);
			return isoOf(y, mo, d);
		}
		return nextOf(ref, mo, d);
	}
	const named = new RegExp(`\\b(\\d{1,2})\\.?\\s*(${MONTHS.join('|')})\\b`).exec(s);
	if (named) return nextOf(ref, MONTHS.indexOf(named[2]) + 1, Number(named[1]));
	if (/\bheute\b/.test(s)) return ref;
	if (/\buebermorgen\b/.test(s)) return addDays(ref, 2);
	if (/\bmorgen\b/.test(s) && !/\bmorgens\b/.test(s)) return addDays(ref, 1);
	const wd = new RegExp(`\\b(${WEEKDAYS.join('|')})s?\\b`).exec(s);
	if (wd) {
		let offset = (WEEKDAYS.indexOf(wd[1]) + 1 - isoWeekday(ref) + 7) % 7;
		if (offset === 0 && !/\bheute\b/.test(s)) offset = 7;
		if (/naechste woche|kommende woche/.test(s) && offset < 7 && isoWeekday(ref) <= 5) {
			offset += offset + isoWeekday(ref) > 7 ? 0 : 7;
		}
		return addDays(ref, offset);
	}
	return null;
}

function nextOf(ref: string, month: number, day: number): string | null {
	const year = Number(ref.slice(0, 4));
	const iso = isoOf(year, month, day);
	if (iso && iso >= addDays(ref, -1)) return iso;
	return isoOf(year + 1, month, day);
}

/** Uhrzeiten im Satz („um 15 Uhr“, „15:30“, „von 15 bis 17 Uhr“) – ohne Datumsangaben */
export function chatTimes(sentence: string): string[] {
	const s = low(sentence)
		.replace(/\b\d{1,2}\.\s?\d{1,2}\.(\d{2,4})?(?!\d)/g, ' ')
		.replace(/\b\d+(?:[,.]\d{1,2})?\s*(?:€|euro\b|eur\b)/g, ' ');
	const out: string[] = [];
	const re = /\b([01]?\d|2[0-3])(?:[:.]([0-5]\d))?\s*(uhr)?\b/g;
	for (const m of s.matchAll(re)) {
		if (!m[2] && !m[3]) {
			// „von 15 bis 17 Uhr“: die erste Zahl zählt, wenn eine Uhr-Zeit folgt
			if (!/^\s*(-|–|bis)\s*\d{1,2}(?:[:.]\d{2})?\s*uhr/.test(s.slice(m.index + m[0].length)))
				continue;
		}
		out.push(`${m[1].padStart(2, '0')}:${m[2] ?? '00'}`);
	}
	return out;
}

/** Schulstunden: Ende der n-ten Stunde (übliche Zeiten, gern im Vorschlag ändern) */
const LESSON_END = ['', '08:45', '09:30', '10:35', '11:20', '12:25', '13:10', '14:00', '14:45'];

const EVENT_WORDS: [RegExp, string][] = [
	[/elternabend/, 'Elternabend'],
	[/elternsprechtag/, 'Elternsprechtag'],
	[/elterngespraech/, 'Elterngespräch'],
	[/wandertag/, 'Wandertag'],
	[/ausflug/, 'Ausflug'],
	[/klassenfahrt/, 'Klassenfahrt'],
	[/sportfest|bundesjugendspiele/, 'Sportfest'],
	[/sommerfest/, 'Sommerfest'],
	[/weihnachtsfeier/, 'Weihnachtsfeier'],
	[/laterne|martinsumzug|sankt martin|st\. martin/, 'Laternenumzug'],
	[/fotograf/, 'Fotograf'],
	[/auffuehrung|theater/, 'Aufführung'],
	[/konzert/, 'Konzert'],
	[/flohmarkt|basar/, 'Basar'],
	[/projekttag|projektwoche/, 'Projekttag'],
	[/infoabend|informationsabend/, 'Infoabend'],
	[/fest\b|feier\b/, 'Fest'],
	[/kennenlern/, 'Kennenlernen'],
	[/treffen\b/, 'Treffen']
];

const SPECIAL =
	/(frueher|eher) (schluss|aus|frei|abholen)|unterricht endet|endet (der |die )?(unterricht|schule|kita|hort|ogs)|schluss (ist )?(schon )?um|endet (heute |morgen )?(schon )?(um|nach)|schulschluss|nach der \d\.? stunde|unterrichtsfrei|faellt (komplett |ganz )?aus|(kita|hort|schule|ogs) (ist |bleibt )?(zu|geschlossen)|schliesstag|paedagogischer tag|studientag|streik|abholung (heute |morgen )?(schon )?um/;
const CLOSED =
	/unterrichtsfrei|faellt (komplett |ganz )?aus|geschlossen|(ist|bleibt) zu\b|schliesstag|paedagogischer tag|studientag|streik/;
const BRING =
	/mitbringen|mitgeben|mitnehmen|dabei haben|dabeihaben|einpacken|nicht vergessen|denkt (bitte )?an|braucht (jedes kind|jeder)|benoetig/;
const BUY = /\bkaufen\b|besorgen|anschaffen|materialliste|einkaufsliste/;
const DEADLINE =
	/abgeben|unterschreiben|unterschrieben|anmelden|anmeldung|zurueckgeben|zurueck an|einreichen|ausfuellen|rueckmeld|eintragen|melden/;
const TRANSFER = /ueberweis|konto|iban|paypal|einzahlen/;
const MONEY = /(\d+(?:[,.]\d{1,2})?)\s*(?:€|euro\b|eur\b)/;
const FOR_WHAT = /f(?:ü|ue)r (?:den |die |das )?([\p{L}-]{3,30})/iu;
const SENSITIVE =
	/laeuse|kopflaeuse|laus\b|ansteckend|scharlach|magen-darm|noroviren|windpocken|verhalten|mobbing|gewalt|zeugnis|noten\b|versetzung|foerder|diagnost|therapie|jugendamt|vertraulich/;

const FILLER = new Set(
	(
		'bitte liebe eltern hallo zusammen ihr lieben alle erinnerung info kinder kind jedes jeder ' +
		'eure ihre euren ihren unbedingt sollen sollten muessen brauchen braucht benoetigen benoetigt ' +
		'wird werden noch auch ausserdem mitbringen mitgeben mitnehmen dabei haben dabeihaben einpacken ' +
		'nicht vergessen denkt an gebt geben sie packt heute morgen uebermorgen am zum fuer naechste ' +
		'naechsten naechster kommende kommenden woche ein eine einen kaufen besorgen den die das der ' +
		'dem mit in im und ist sind es wir ich ' +
		WEEKDAYS.flatMap((d) => [d, `${d}s`]).join(' ')
	).split(' ')
);

/** Mitbringsel aus einem Satz: „bitte Turnbeutel und Brotdose mitgeben“ → [Turnbeutel, Brotdose] */
export function chatItems(sentence: string): string[] {
	const words = sentence
		.replace(/\b\d{1,2}\.\s?\d{1,2}\.(\d{2,4})?(?!\d)/g, ' ')
		.replace(/\b\d{1,2}(?::\d{2})?\s*uhr\b/gi, ' ')
		.replace(/\bf(?:ü|ue)r (?:den |die |das )?[\p{L}-]+/giu, ' ')
		.replace(/[!?:;()"„“]/g, ' ');
	return words
		.split(/,|\bund\b|\bsowie\b|\boder\b|\s-\s|\./i)
		.map((part) =>
			part
				.split(/\s+/)
				.filter((w) => w && !FILLER.has(low(w)))
				.join(' ')
				.trim()
		)
		.map((p) => p.replace(/^(?:\d+\s*(?:€|euro\b|eur\b).*)$/i, '').trim())
		.filter((p) => p.length >= 3 && p.length <= 40 && /\p{L}{3}/u.test(p))
		.slice(0, 5);
}

function sentences(text: string): string[] {
	return text
		.split(/\n+|(?<=[!?])\s+|(?<=\p{L}{2}\.)\s+/u)
		.map((s) => s.trim())
		.filter(Boolean);
}

const TITLE_CASE = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Wer ist gemeint? Vorname eines Kindes im Text */
function childIn(sentence: string, children: string[]): string | null {
	const words = new Set(sentence.split(/[^\p{L}]+/u).map(fold));
	const hits = children.filter((c) => words.has(fold(c.split(/\s+/)[0])));
	return hits.length === 1 ? hits[0] : null;
}

/**
 * Regeln statt KI: liefert die Antwort in der Form von LETTER_SCHEMA. `today` ist der Tag
 * der Auswertung; relative Angaben („morgen“) gelten ab dem Tag der Nachricht.
 */
export function chatAnswer(text: string, today: string, children: string[]) {
	const events: {
		title: string;
		date: string;
		start: string | null;
		end: string | null;
		child: string | null;
	}[] = [];
	const items: { item: string; date: string; child: string | null }[] = [];
	const specials: { title: string; date: string; end: string | null; child: string | null }[] = [];
	const deadlines: { title: string; date: string; child: string | null }[] = [];
	const bills: { payee: string; amount: number; due: string | null }[] = [];
	const shopping: { item: string; by: string | null; child: string | null }[] = [];
	let sensitive = false;

	// Mehrere Nachrichten hintereinander von derselben Person am selben Tag gehören zusammen
	let carry: { sender: string | null; day: string; date: string | null } | null = null;
	for (const msg of splitChat(text, today)) {
		let lastDate: string | null =
			carry && carry.sender === msg.sender && carry.day === msg.day ? carry.date : null;
		for (const raw of sentences(msg.text)) {
			const s = low(raw);
			if (SENSITIVE.test(s)) sensitive = true;
			const date: string | null = chatDate(raw, msg.day) ?? lastDate;
			if (date) lastDate = date;
			const child = childIn(raw, children);
			const times = chatTimes(raw);
			const money = MONEY.exec(s);
			const shortTitle = TITLE_CASE(raw.replace(/\s+/g, ' ').trim()).slice(0, 80);

			if (SPECIAL.test(s) && date) {
				const lesson = /nach der (\d)\.? stunde/.exec(s);
				const end = CLOSED.test(s)
					? null
					: (times[0] ?? (lesson ? LESSON_END[Number(lesson[1])] || null : null));
				specials.push({
					title: end ? `Früher Schluss um ${end}` : shortTitle,
					date,
					end,
					child
				});
				continue;
			}
			if (money && TRANSFER.test(s)) {
				const amount = Number(money[1].replace(',', '.'));
				const forWhat = FOR_WHAT.exec(raw);
				const bis = /\bbis\b/.test(s) ? date : null;
				bills.push({ payee: forWhat ? TITLE_CASE(forWhat[1]) : 'Klassenkasse', amount, due: bis });
				continue;
			}
			const event = EVENT_WORDS.find(([re]) => re.test(s));
			if (event && date && !/\bbis\b/.test(s)) {
				events.push({
					title: event[1],
					date,
					start: times[0] ?? null,
					end: times[1] ?? null,
					child
				});
			}
			if (date && /\bbis\b/.test(s) && DEADLINE.test(s)) {
				deadlines.push({ title: shortTitle, date, child });
				continue;
			}
			if (BUY.test(s)) {
				for (const item of chatItems(raw)) shopping.push({ item, by: date, child });
				continue;
			}
			if (date && (BRING.test(s) || (money && /einsammeln|mit in die schule|mitgeben/.test(s)))) {
				if (money) {
					const forWhat = FOR_WHAT.exec(raw);
					items.push({
						item: `${money[1].replace('.', ',')} €${forWhat ? ` für ${forWhat[1]}` : ''}`,
						date,
						child
					});
				} else for (const item of chatItems(raw)) items.push({ item, date, child });
			}
		}
		carry = { sender: msg.sender, day: msg.day, date: lastDate };
	}
	const count =
		events.length +
		items.length +
		specials.length +
		deadlines.length +
		bills.length +
		shopping.length;
	return {
		readable: true,
		title: 'Aus dem Klassenchat',
		summary: count
			? `${count === 1 ? 'Ein Hinweis' : `${count} Hinweise`} im Chat erkannt – bitte prüfen.`
			: 'Im Text habe ich keinen Termin, kein Mitbringsel und keine Frist erkannt.',
		sensitive,
		events,
		items,
		deadlines,
		specials,
		bills,
		shopping,
		choices: [] as never[]
	};
}
