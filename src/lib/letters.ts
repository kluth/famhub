/**
 * Elternbrief-Scanner: Claude liest Fotos eines Briefs und schlägt Termine, Mitbringsel und
 * Fristen vor. Hier steht, was Claude gefragt wird, und die strenge Prüfung der Antwort.
 * Übernommen wird nur, was die Eltern danach bestätigen.
 */
import { addDays } from '#lib/chores/schedule.js';
import { fold } from '#lib/voice/text.js';

export type LetterProposal =
	| {
			id: string;
			kind: 'event';
			title: string;
			date: string;
			/** HH:MM oder null = ganztägig */
			start: string | null;
			end: string | null;
			memberId: string | null;
	  }
	| { id: string; kind: 'pack'; title: string; date: string; memberId: string | null }
	| { id: string; kind: 'deadline'; title: string; date: string; memberId: string | null }
	| {
			id: string;
			kind: 'special';
			title: string;
			date: string;
			/** Schluss bzw. Abholzeit HH:MM; null = ganz geschlossen */
			end: string | null;
			memberId: string | null;
	  }
	| {
			id: string;
			/** Materialliste: auf die Einkaufsliste (P21) */
			kind: 'buy';
			title: string;
			/** Bis wann es da sein muss (sonst heute) */
			date: string;
			memberId: string | null;
	  }
	| {
			id: string;
			/** Auswahl: eins von mehreren Zeitfenstern (Elterngespräch, Helferliste) */
			kind: 'choice';
			title: string;
			date: string;
			start: string;
			end: string | null;
			memberId: string | null;
			/** Vom Server gefüllt: passt es? null = frei, sonst der Grund */
			conflict?: string | null;
	  }
	| {
			id: string;
			/** Ausweichtermin: ein Termin wird verschoben (P13) */
			kind: 'moved';
			title: string;
			/** Neuer Tag */
			date: string;
			start: string | null;
			end: string | null;
			/** Ursprünglicher Tag, falls genannt */
			from: string | null;
			memberId: string | null;
			/** Vom Server gefüllt: dieser Termin im Kalender wird ersetzt */
			existing?: { id: string; title: string } | null;
	  }
	| {
			id: string;
			/** Geld mitgeben (P13): kommt als Mitbringsel auf den Tag */
			kind: 'money';
			/** Wofür */
			title: string;
			date: string;
			amountCents: number;
			memberId: string | null;
	  }
	| {
			id: string;
			kind: 'bill';
			/** Wer das Geld bekommt */
			title: string;
			/** Fällig am */
			date: string;
			amountCents: number;
			memberId: null;
	  };

export type LetterResult = {
	title: string;
	summary: string;
	proposals: LetterProposal[];
	/** Vertraulich (Gesundheit, Verhalten, Noten …): nur für die Eltern, nie am Tablet */
	sensitive: boolean;
};

/** Höchstens so viele Seiten (Fotos) pro Brief */
export const MAX_PAGES = 4;
/**
 * Größe einer Seite nach dem Verkleinern im Browser (Byte). Der Server nimmt pro Anfrage
 * höchstens 1 MB an (BODY_SIZE_LIMIT), vier Seiten müssen zusammen hineinpassen.
 */
export const MAX_PAGE_BYTES = 240_000;
/** Ein PDF muss allein unter die Grenze passen */
export const MAX_PDF_BYTES = 900_000;
/** Lange Kante der Fotos: Text bleibt lesbar, die Datei klein */
export const PAGE_EDGE = 1400;
export const LETTER_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
export type LetterType = (typeof LETTER_TYPES)[number];

const MAX_PROPOSALS = 20;
const TITLE_MAX = 80;
/** Rechnungen darüber sind eher Lesefehler */
const MAX_BILL_CENTS = 100_000_00;

const nullableString = { type: ['string', 'null'] } as const;
const DATE_DESC = 'Datum als YYYY-MM-DD';
const CHILD_DESC =
	'Vorname des betroffenen Kindes genau wie in der Liste der Familie, sonst null (alle oder unklar)';

export const LETTER_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: [
		'readable',
		'title',
		'summary',
		'sensitive',
		'events',
		'items',
		'deadlines',
		'specials',
		'bills',
		'shopping',
		'choices',
		'moved',
		'money'
	],
	properties: {
		readable: {
			type: 'boolean',
			description: 'false, wenn das kein lesbarer Brief, Aushang oder Zettel ist'
		},
		title: { type: 'string', description: 'Worum es geht, höchstens 6 Wörter' },
		summary: {
			type: 'string',
			description: 'Das Wichtigste für Eltern in 1–3 kurzen Sätzen'
		},
		sensitive: {
			type: 'boolean',
			description:
				'true, wenn Kinder das nicht am Familien-Tablet lesen sollten: Gesundheit eines Kindes, Läuse, Verhalten, Noten, Versetzung, Förderbedarf, Konflikte, Kinderschutz'
		},
		shopping: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['item', 'by', 'child'],
				properties: {
					item: {
						type: 'string',
						description: 'Was gekauft werden muss, mit Menge, z. B. „2 Hefte DIN A4 liniert“'
					},
					by: { ...nullableString, description: `Bis wann, ${DATE_DESC}; null, wenn offen` },
					child: { ...nullableString, description: CHILD_DESC }
				}
			}
		},
		choices: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['title', 'date', 'start', 'end', 'child'],
				properties: {
					title: { type: 'string', description: 'Wofür, z. B. „Elterngespräch“' },
					date: { type: 'string', description: DATE_DESC },
					start: { type: 'string', description: 'Beginn HH:MM' },
					end: { ...nullableString, description: 'Ende HH:MM oder null' },
					child: { ...nullableString, description: CHILD_DESC }
				}
			}
		},
		moved: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['title', 'from', 'date', 'start', 'end', 'child'],
				properties: {
					title: { type: 'string', description: 'Was verschoben wird, z. B. „Sportfest“' },
					from: {
						...nullableString,
						description: `Ursprünglicher Tag, ${DATE_DESC}; null, wenn nicht genannt`
					},
					date: { type: 'string', description: `Neuer Tag (Ausweichtermin), ${DATE_DESC}` },
					start: { ...nullableString, description: 'Beginn HH:MM oder null (ganztägig)' },
					end: { ...nullableString, description: 'Ende HH:MM oder null' },
					child: { ...nullableString, description: CHILD_DESC }
				}
			}
		},
		money: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['purpose', 'amount', 'date', 'child'],
				properties: {
					purpose: { type: 'string', description: 'Wofür, kurz, z. B. „Ausflug Zoo“' },
					amount: { type: 'number', description: 'Betrag in Euro, z. B. 5 oder 2.5' },
					date: { type: 'string', description: `An welchem Tag mitgeben, ${DATE_DESC}` },
					child: { ...nullableString, description: CHILD_DESC }
				}
			}
		},
		events: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['title', 'date', 'start', 'end', 'child'],
				properties: {
					title: { type: 'string' },
					date: { type: 'string', description: DATE_DESC },
					start: { ...nullableString, description: 'Beginn HH:MM oder null (ganztägig)' },
					end: { ...nullableString, description: 'Ende HH:MM oder null' },
					child: { ...nullableString, description: CHILD_DESC }
				}
			}
		},
		items: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['item', 'date', 'child'],
				properties: {
					item: { type: 'string', description: 'Was mitgebracht werden muss, kurz' },
					date: { type: 'string', description: DATE_DESC },
					child: { ...nullableString, description: CHILD_DESC }
				}
			}
		},
		specials: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['title', 'date', 'end', 'child'],
				properties: {
					title: {
						type: 'string',
						description: 'Kurz, z. B. „Unterrichtsschluss nach der 4. Stunde“'
					},
					date: { type: 'string', description: DATE_DESC },
					end: {
						...nullableString,
						description:
							'Uhrzeit HH:MM, ab der das Kind abgeholt werden muss bzw. Schluss ist; null, wenn ganz geschlossen'
					},
					child: { ...nullableString, description: CHILD_DESC }
				}
			}
		},
		deadlines: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['title', 'date', 'child'],
				properties: {
					title: {
						type: 'string',
						description: 'Was bis wann zu erledigen ist, z. B. „Abschnitt unterschreiben“'
					},
					date: { type: 'string', description: DATE_DESC },
					child: { ...nullableString, description: CHILD_DESC }
				}
			}
		},
		bills: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['payee', 'amount', 'due'],
				properties: {
					payee: {
						type: 'string',
						description: 'Wer das Geld bekommt, kurz, z. B. „Stadtwerke“ oder „Kita Sonnenschein“'
					},
					amount: {
						type: 'number',
						description: 'Zu zahlender Betrag in Euro, z. B. 89.5'
					},
					due: {
						...nullableString,
						description: `Fällig am, ${DATE_DESC}; null, wenn nicht genannt`
					}
				}
			}
		}
	}
} as const;

export const LETTER_SYSTEM = `Du liest Elternbriefe, Aushänge und Zettel aus Kita und Schule für eine deutsche Familie.
Die Fotos können schief, unscharf oder abgeschnitten sein. Entnimm nur, was wirklich darin steht – erfinde nichts.

- events: Termine mit Datum (Elternabend, Ausflug, Fotograf, Schließtag, Fest). Bei Uhrzeit start/end setzen,
  sonst null. Ein mehrtägiger Termin (z. B. Klassenfahrt) wird ein Eintrag pro Tag nur, wenn die Tage
  unterschiedlich ablaufen; sonst ein Eintrag am ersten Tag mit dem Zeitraum im Titel.
- items: Was ein Kind an einem bestimmten Tag mitbringen muss (Turnbeutel, Brotdose, Gummistiefel). Ein
  Eintrag pro Sache, kurz formuliert. Geld gehört zu money.
- money: Bargeld, das ein Kind an einem Tag mitbringen soll (Ausflugsgeld, Kopiergeld, Eintritt): Betrag in
  Euro, wofür und an welchem Tag. Überweisungen und Rechnungen gehören zu bills.
- moved: Ausweichtermine – ein Termin wird verschoben oder findet bei schlechtem Wetter an einem anderen
  Tag statt („Sportfest wird auf den 12.6. verlegt“, „Ausweichtermin bei Regen: Freitag“). from ist der
  ursprüngliche Tag (null, wenn nicht genannt), date der neue. Den neuen Tag nicht zusätzlich unter events.
- specials: Tage, an denen Kita oder Schule anders endet als sonst: früher Schluss („Unterricht endet um
  11:30“, „nach der 4. Stunde“ – dann die Uhrzeit, falls genannt), pädagogischer Tag, Schließtag, Streik.
  end ist die Uhrzeit, ab der abgeholt werden muss; null, wenn den ganzen Tag geschlossen ist. Steht so ein
  Tag auch als Termin im Brief, trotzdem hier eintragen.
- deadlines: Was die Eltern bis zu einem Datum erledigen müssen (Abschnitt unterschreiben, Geld überweisen,
  anmelden). Steht kein Datum dabei, lass es weg. Kündigungsfristen von Verträgen gehören auch hierher
  („Vertrag Handy kündigen bis …“).
- bills: Rechnungen, Zahlungsaufforderungen und Beitragsbescheide (Kita-Beitrag, Stadtwerke, Handwerker,
  Versicherung): wer das Geld bekommt, der Betrag in Euro und wann er fällig ist. Bereits bezahlte Beträge
  (Quittung, Kassenbon) und reine Preisangaben gehören nicht hierher.
- shopping: Materiallisten zum Kaufen (Hefte, Stifte, Bastelsachen, Sportschuhe für die Halle): ein Eintrag
  pro Sache mit Menge. Was das Kind nur von zu Hause mitbringt, gehört zu items.
- choices: Zeitfenster zur Auswahl (Elterngespräche, Helferliste, Sprechstunde): ein Eintrag je
  angebotenem Termin. Die Familie sucht sich einen aus.
- sensitive: true bei Gesundheit eines Kindes, Läusen, Verhalten, Noten, Förderbedarf oder Konflikten.

Datumsangaben ohne Jahr beziehen sich auf das nächste passende Datum ab heute. Wochentage wie „nächsten
Donnerstag“ rechnest du vom heutigen Datum aus. Sprache der Ausgabe: Deutsch.`;

export function letterPrompt(today: string, weekday: string, children: string[]): string {
	return [
		`Heute ist ${weekday}, der ${today}.`,
		children.length
			? `Kinder der Familie: ${children.join(', ')}.`
			: 'Die Familie hat keine Kinder eingetragen.',
		'Lies den Brief auf den Bildern bzw. im Dokument.'
	].join('\n');
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function validDate(value: unknown): value is string {
	if (typeof value !== 'string' || !DATE.test(value)) return false;
	const d = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function text(value: unknown, max: number): string {
	return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function time(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const m = /^(\d{1,2})[:.](\d{2})$/.exec(value.trim());
	if (!m) return null;
	const t = `${m[1].padStart(2, '0')}:${m[2]}`;
	return TIME.test(t) ? t : null;
}

export type LetterMember = { id: string; displayName: string };

/** Vorname aus Claudes Antwort einem Mitglied zuordnen (Groß/Klein, Umlaute egal) */
export function matchMember(name: unknown, members: LetterMember[]): string | null {
	if (typeof name !== 'string' || !name.trim()) return null;
	const wanted = fold(name.trim());
	const exact = members.filter((m) => fold(m.displayName) === wanted);
	if (exact.length === 1) return exact[0].id;
	const first = members.filter((m) => fold(m.displayName.split(/\s+/)[0]) === wanted);
	return first.length === 1 ? first[0].id : null;
}

/**
 * Claudes Antwort streng prüfen. Unbrauchbare Einträge fallen weg, ebenso Termine in der
 * Vergangenheit und weiter als zwei Jahre voraus. null: kein lesbarer Brief.
 */
export function parseLetterAnswer(
	json: unknown,
	members: LetterMember[],
	today: string,
	newId: () => string
): LetterResult | null {
	if (!json || typeof json !== 'object') return null;
	const a = json as Record<string, unknown>;
	if (a.readable === false) return null;
	const latest = addDays(today, 730);
	const inRange = (date: unknown): date is string =>
		validDate(date) && date >= today && date <= latest;
	const list = (key: string) =>
		(Array.isArray(a[key]) ? (a[key] as unknown[]) : []).filter(
			(e): e is Record<string, unknown> => !!e && typeof e === 'object'
		);

	const proposals: LetterProposal[] = [];
	for (const e of list('events')) {
		const title = text(e.title, TITLE_MAX);
		if (!title || !inRange(e.date)) continue;
		const start = time(e.start);
		let end = start ? time(e.end) : null;
		if (end && start && end <= start) end = null;
		const memberId = matchMember(e.child, members);
		proposals.push({ id: newId(), kind: 'event', title, date: e.date, start, end, memberId });
	}
	for (const e of list('items')) {
		const title = text(e.item, 40);
		if (!title || !inRange(e.date)) continue;
		proposals.push({
			id: newId(),
			kind: 'pack',
			title,
			date: e.date,
			memberId: matchMember(e.child, members)
		});
	}
	for (const e of list('specials')) {
		const title = text(e.title, TITLE_MAX);
		if (!title || !inRange(e.date)) continue;
		proposals.push({
			id: newId(),
			kind: 'special',
			title,
			date: e.date,
			end: time(e.end),
			memberId: matchMember(e.child, members)
		});
	}
	for (const e of list('deadlines')) {
		const title = text(e.title, TITLE_MAX);
		if (!title || !inRange(e.date)) continue;
		proposals.push({
			id: newId(),
			kind: 'deadline',
			title,
			date: e.date,
			memberId: matchMember(e.child, members)
		});
	}
	for (const e of list('bills')) {
		const title = text(e.payee, 60);
		const amount = typeof e.amount === 'number' ? Math.round(e.amount * 100) : 0;
		if (!title || !(amount > 0) || amount > MAX_BILL_CENTS) continue;
		// Ohne Fälligkeit: üblich sind zwei Wochen Zahlungsziel
		const date = e.due === null || e.due === undefined ? addDays(today, 14) : e.due;
		if (!inRange(date)) continue;
		proposals.push({ id: newId(), kind: 'bill', title, date, amountCents: amount, memberId: null });
	}
	for (const e of list('shopping')) {
		const title = text(e.item, 60);
		if (!title) continue;
		const date = e.by === null || e.by === undefined ? today : e.by;
		proposals.push({
			id: newId(),
			kind: 'buy',
			title,
			date: inRange(date) ? date : today,
			memberId: matchMember(e.child, members)
		});
	}
	for (const e of list('moved')) {
		const title = text(e.title, TITLE_MAX);
		if (!title || !inRange(e.date)) continue;
		const start = time(e.start);
		let end = start ? time(e.end) : null;
		if (end && start && end <= start) end = null;
		const from = validDate(e.from) && e.from !== e.date ? e.from : null;
		const memberId = matchMember(e.child, members);
		proposals.push({ id: newId(), kind: 'moved', title, date: e.date, start, end, from, memberId });
	}
	for (const e of list('money')) {
		const title = text(e.purpose, 40);
		const amount = typeof e.amount === 'number' ? Math.round(e.amount * 100) : 0;
		if (!title || !(amount > 0) || amount > MAX_CASH_CENTS || !inRange(e.date)) continue;
		proposals.push({
			id: newId(),
			kind: 'money',
			title,
			date: e.date,
			amountCents: amount,
			memberId: matchMember(e.child, members)
		});
	}
	for (const e of list('choices')) {
		const title = text(e.title, TITLE_MAX);
		const start = time(e.start);
		if (!title || !start || !inRange(e.date)) continue;
		let end = time(e.end);
		if (end && end <= start) end = null;
		const memberId = matchMember(e.child, members);
		proposals.push({ id: newId(), kind: 'choice', title, date: e.date, start, end, memberId });
	}
	const title = text(a.title, 60) || 'Elternbrief';
	const summary = text(a.summary, 400);
	if (!summary && proposals.length === 0) return null;
	// Doppelte (gleiche Art, Titel und Tag) nur einmal
	const seen = new Set<string>();
	const unique = proposals.filter((p) => {
		const key = `${p.kind}|${fold(p.title)}|${p.date}|${'start' in p ? p.start : ''}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
	return {
		title,
		summary,
		proposals: unique.slice(0, MAX_PROPOSALS),
		sensitive: a.sensitive === true
	};
}

export const PROPOSAL_LABELS: Record<LetterProposal['kind'], string> = {
	event: 'Termin',
	pack: 'Mitbringen',
	deadline: 'Frist',
	special: 'Sondertag',
	bill: 'Rechnung',
	buy: 'Einkaufen',
	choice: 'Zur Auswahl',
	moved: 'Ausweichtermin',
	money: 'Geld mitgeben'
};

/** Bargeld fürs Kind: mehr als 200 € gibt man keinem Kind mit */
export const MAX_CASH_CENTS = 20_000;

/** „12.6.“ */
export function shortDate(day: string): string {
	return `${Number(day.slice(8, 10))}.${Number(day.slice(5, 7))}.`;
}

/** „5 €“, „2,50 €“ */
export function cashLabel(cents: number): string {
	return cents % 100 === 0 ? `${cents / 100} €` : `${(cents / 100).toFixed(2).replace('.', ',')} €`;
}

/** Text fürs Mitbringsel: „5 € für Ausflug Zoo (passend)“ */
export function moneyItem(cents: number, purpose: string): string {
	return `${cashLabel(cents)} für ${purpose} (passend)`.slice(0, 80);
}

const STOP = new Set([
	'der',
	'die',
	'das',
	'und',
	'fuer',
	'mit',
	'von',
	'zum',
	'zur',
	'klasse',
	'termin'
]);
function keyWords(title: string): string[] {
	return title
		.split(/[\s\-/,.;:()„“"]+/)
		.map(fold)
		.filter((w) => w.length >= 4 && !STOP.has(w));
}

/**
 * Ausweichtermin: welcher Termin im Kalender wird verschoben? Gesucht wird am ursprünglichen
 * Tag ein änderbarer, nicht wiederkehrender Termin mit einem gemeinsamen Stichwort.
 */
export function findMovedEvent<
	T extends { title: string; date: string; writable: boolean; recurring: boolean }
>(moved: { title: string; from: string | null }, events: T[]): T | null {
	if (!moved.from) return null;
	const words = keyWords(moved.title);
	if (!words.length) return null;
	return (
		events.find(
			(e) =>
				e.date === moved.from &&
				e.writable &&
				!e.recurring &&
				keyWords(e.title).some((w) => words.some((m) => w.includes(m) || m.includes(w)))
		) ?? null
	);
}

/**
 * Passt ein Zeitfenster? Überschneidung mit einem Termin der Familie, oder alle Eltern
 * arbeiten/schlafen dann (Schichtplan). null: passt.
 */
export function choiceConflict(
	choice: { date: string; start: string; end: string | null },
	busy: { title: string; date: string; start: string; end: string }[],
	parentsFree: (date: string, time: string) => string[] | null
): string | null {
	const end = choice.end ?? addMinutes(choice.start, 30);
	const clash = busy.find((b) => b.date === choice.date && b.start < end && b.end > choice.start);
	if (clash) return `Überschneidung mit „${clash.title}“ (${clash.start})`;
	const why = parentsFree(choice.date, choice.start);
	return why && why.length ? why.join(', ') : null;
}

function addMinutes(hm: string, add: number): string {
	const m = Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) + add;
	const c = Math.min(m, 23 * 60 + 59);
	return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`;
}

/** Bild für ein Mitbringsel aus dem Elternbrief: geraten nach Stichwort */
export function packIcon(item: string): string {
	const w = fold(item);
	const rules: [RegExp, string][] = [
		[/geld|euro|€|\d+ ?eur/, '💶'],
		[/turn|sport|gymnastik/, '👟'],
		[/schwimm|bade/, '🩱'],
		[/brot|essen|snack|vesper|frühstück|fruehstueck/, '🥪'],
		[/trink|flasche/, '🧃'],
		[/stiefel|matsch/, '🥾'],
		[/regen/, '🧥'],
		[/mütze|muetze|handschuh|schal/, '🧤'],
		[/sonnen/, '🧢'],
		[/zettel|abschnitt|formular|unterschrift|brief/, '📝'],
		[/buch|heft/, '📚'],
		[/mal|kleber|schere|stift|bastel/, '✏️'],
		[/kuschel|tier/, '🧸'],
		[/wechsel|kleidung/, '👕']
	];
	return rules.find(([re]) => re.test(w))?.[1] ?? '🎒';
}
