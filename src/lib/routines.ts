/**
 * Eigene Routinen aus Bausteinen (Idee aus dem Familienrat): ein Satz wie „Wir haben
 * verschlafen!“ löst mehrere Funktionen der App nacheinander oder gleichzeitig aus – Checkliste aufs Tablet,
 * „Wer kann fahren?“, Terminkonflikte, Push an die Eltern, beliebige Sprachbefehle …
 *
 * Reine Logik ohne Datenbank: Bausteine, Prüfung, Vorlagen, Auslöse-Sätze, Konflikte.
 */
import { KIOSK_PAGES, type KioskPage } from '#lib/voice/intents.js';

export const MAX_ROUTINES = 30;
export const MAX_STEPS = 12;
export const MAX_PHRASES = 6;
export const MAX_ITEMS = 20;

export const STEP_KINDS = {
	say: { label: 'Ansage', icon: '🗣️', hint: 'Das Tablet sagt einen Satz.' },
	voice: {
		label: 'Sprachbefehl',
		icon: '🎙️',
		hint: 'Jeder Satz, den das Tablet versteht – also jede Funktion der App („Setz Brot auf die Liste“, „Timer 10 Minuten“).'
	},
	checklist: {
		label: 'Checkliste',
		icon: '✅',
		hint: 'Eine Liste zum Abhaken; das Tablet zeigt sie an. Ist sie schon da, wird sie neu gefüllt.'
	},
	drivers: {
		label: 'Wer kann fahren?',
		icon: '🚗',
		hint: 'Schaut, welcher Erwachsene da ist und in der nächsten Zeit keinen Termin hat.'
	},
	conflicts: {
		label: 'Terminkonflikte',
		icon: '⚠️',
		hint: 'Warnt vor Terminen in den nächsten Stunden und vor Überschneidungen.'
	},
	notify: { label: 'Push an die Eltern', icon: '📲', hint: 'Schickt eine Mitteilung aufs Handy.' },
	show: { label: 'Seite am Tablet zeigen', icon: '🖥️', hint: 'Wechselt am Tablet auf eine Seite.' },
	timer: { label: 'Timer', icon: '⏱️', hint: 'Startet einen Timer am Tablet.' }
} as const;

export type StepKind = keyof typeof STEP_KINDS;

type StepBody =
	| { kind: 'say'; text: string }
	| { kind: 'voice'; text: string }
	| { kind: 'checklist'; text: string; items: string[] }
	| { kind: 'drivers'; minutes: number }
	| { kind: 'conflicts'; minutes: number }
	| { kind: 'notify'; text: string }
	| { kind: 'show'; page: KioskPage }
	| { kind: 'timer'; minutes: number; text: string };

/** `together`: läuft gleichzeitig mit dem Baustein davor (statt danach) */
export type RoutineStep = StepBody & { together?: boolean };

export function isStepKind(v: string): v is StepKind {
	return Object.hasOwn(STEP_KINDS, v);
}

export function isKioskPage(v: string): v is KioskPage {
	return Object.hasOwn(KIOSK_PAGES, v);
}

export type StepInput = {
	kind: string;
	text?: string;
	items?: string;
	minutes?: string;
	page?: string;
	/** „on“: gleichzeitig mit dem Baustein davor */
	together?: string;
};

const clean = (s: string | undefined, max: number) =>
	(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Baustein aus Formularfeldern; Fehlertext statt Baustein, wenn etwas fehlt */
export function parseStep(input: StepInput): RoutineStep | string {
	const body = parseBody(input);
	if (typeof body === 'string' || input.together !== 'on') return body;
	return { ...body, together: true };
}

function parseBody(input: StepInput): StepBody | string {
	const kind = input.kind;
	if (!isStepKind(kind)) return 'Bitte einen Baustein wählen.';
	const text = clean(input.text, 200);
	const minutes = Math.round(Number(input.minutes ?? ''));
	switch (kind) {
		case 'say':
		case 'voice':
		case 'notify':
			if (!text) return 'Bitte einen Text eingeben.';
			return { kind, text };
		case 'checklist': {
			const items = (input.items ?? '')
				.split(/\n|,/)
				.map((s) => clean(s, 60))
				.filter(Boolean)
				.slice(0, MAX_ITEMS);
			if (!text) return 'Wie heißt die Checkliste?';
			if (!items.length) return 'Bitte mindestens einen Punkt eintragen (je Zeile).';
			return { kind, text: text.slice(0, 40), items };
		}
		case 'drivers':
		case 'conflicts': {
			const m = Number.isFinite(minutes) && minutes > 0 ? Math.min(minutes, 24 * 60) : 120;
			return { kind, minutes: m };
		}
		case 'show': {
			const page = input.page ?? '';
			if (!isKioskPage(page)) return 'Bitte eine Seite wählen.';
			return { kind, page };
		}
		case 'timer':
			if (!Number.isFinite(minutes) || minutes < 1 || minutes > 180) {
				return 'Timer: 1 bis 180 Minuten.';
			}
			return { kind, minutes, text: text.slice(0, 40) || 'Timer' };
	}
}

/** Gespeicherte Bausteine (JSON) prüfen – Unbekanntes fällt weg */
export function readSteps(value: unknown): RoutineStep[] {
	if (!Array.isArray(value)) return [];
	const out: RoutineStep[] = [];
	for (const v of value.slice(0, MAX_STEPS)) {
		if (!v || typeof v !== 'object') continue;
		const o = v as Record<string, unknown>;
		const step = parseStep({
			kind: typeof o.kind === 'string' ? o.kind : '',
			text: typeof o.text === 'string' ? o.text : undefined,
			items: Array.isArray(o.items) ? o.items.map(String).join('\n') : undefined,
			minutes:
				typeof o.minutes === 'number' || typeof o.minutes === 'string'
					? String(o.minutes)
					: undefined,
			page: typeof o.page === 'string' ? o.page : undefined,
			together: o.together === true ? 'on' : undefined
		});
		if (typeof step !== 'string') out.push(step);
	}
	return out;
}

/**
 * Bausteine in Gruppen: Ein Baustein mit `together` läuft gleichzeitig mit dem davor,
 * sonst beginnt eine neue Gruppe. Gruppen laufen nacheinander (Indizes in Reihenfolge).
 */
export function stepGroups(steps: readonly { together?: boolean }[]): number[][] {
	const groups: number[][] = [];
	steps.forEach((s, i) => {
		const last = groups.at(-1);
		if (s.together && last) last.push(i);
		else groups.push([i]);
	});
	return groups;
}

/**
 * Bausteine ausführen: Gruppen nacheinander, innerhalb einer Gruppe gleichzeitig.
 * Die Ergebnisse kommen in der Reihenfolge der Bausteine zurück, egal wer zuerst fertig ist.
 */
export async function runInGroups<S, R>(
	steps: readonly (S & { together?: boolean })[],
	run: (step: S, index: number) => Promise<R>
): Promise<R[]> {
	const out: R[] = [];
	for (const group of stepGroups(steps)) {
		const results = await Promise.all(group.map((i) => run(steps[i], i)));
		group.forEach((i, k) => (out[i] = results[k]));
	}
	return out;
}

/** Kurzbeschreibung eines Bausteins für die Liste in der App */
export function stepSummary(s: RoutineStep): string {
	switch (s.kind) {
		case 'say':
			return `Sagt: „${s.text}“`;
		case 'voice':
			return `Befehl: „${s.text}“`;
		case 'checklist':
			return `Checkliste „${s.text}“: ${s.items.join(', ')}`;
		case 'drivers':
			return `Wer kann in den nächsten ${s.minutes} Minuten fahren?`;
		case 'conflicts':
			return `Termine und Konflikte der nächsten ${s.minutes} Minuten`;
		case 'notify':
			return `Push an die Eltern: „${s.text}“`;
		case 'show':
			return `Zeigt ${KIOSK_PAGES[s.page]}`;
		case 'timer':
			return `Timer „${s.text}“ über ${s.minutes} Minuten`;
	}
}

// ── Auslöse-Sätze ───────────────────────────────────────────────────────────

export function normalize(text: string): string {
	return text
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z0-9 ]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Auslöse-Sätze aus dem Textfeld (je Zeile oder Komma), ohne Doppelte */
export function parsePhrases(text: string): string[] {
	const out: string[] = [];
	for (const raw of text.split(/\n|,/)) {
		const p = clean(raw, 60).replace(/[!?.]+$/, '');
		if (p && !out.some((o) => normalize(o) === normalize(p))) out.push(p);
	}
	return out.slice(0, MAX_PHRASES);
}

/**
 * Passt ein Satz zu einem Auslöser? Alle Wörter des Auslösers müssen in der Reihenfolge
 * vorkommen („Hilfe, wir haben total verschlafen“ passt zu „wir haben verschlafen“).
 * Ein Ein-Wort-Auslöser muss der ganze Satz sein, damit nichts aus Versehen startet.
 */
export function phraseMatches(phrase: string, spoken: string): boolean {
	const want = normalize(phrase).split(' ').filter(Boolean);
	const have = normalize(spoken).split(' ').filter(Boolean);
	if (!want.length) return false;
	if (want.length === 1) return have.length === 1 && have[0] === want[0];
	let i = 0;
	for (const w of have) if (w === want[i]) i++;
	return i === want.length;
}

export type RoutineLike = { id: string; name: string; phrases: string[]; enabled: boolean };

/** Die Routine mit dem längsten passenden Auslöser */
export function matchRoutine<T extends RoutineLike>(list: readonly T[], spoken: string): T | null {
	let best: { r: T; len: number } | null = null;
	for (const r of list) {
		if (!r.enabled) continue;
		for (const p of [...r.phrases, r.name]) {
			if (!phraseMatches(p, spoken)) continue;
			const len = normalize(p).length;
			if (!best || len > best.len) best = { r, len };
		}
	}
	return best?.r ?? null;
}

// ── Wer kann fahren? Terminkonflikte ───────────────────────────────────────

export type BusyEvent = {
	title: string;
	startAt: Date;
	endAt: Date;
	allDay: boolean;
	memberIds: string[];
};

const hm = (d: Date, tz: string) =>
	new Intl.DateTimeFormat('de-DE', { timeZone: tz, hour: 'numeric', minute: '2-digit' })
		.format(d)
		.replace(/:00$/, '');

/** Erwachsene, die da sind und im Fenster keinen Termin haben */
export function driversAnswer(
	adults: readonly { id: string; name: string; away: string | null }[],
	events: readonly BusyEvent[],
	now: Date,
	minutes: number,
	tz: string
): string {
	if (!adults.length) return 'Es ist kein Erwachsener eingetragen.';
	const until = new Date(now.getTime() + minutes * 60_000);
	const free: string[] = [];
	const busy: string[] = [];
	for (const a of adults) {
		if (a.away) {
			busy.push(`${a.name} ist ${a.away}`);
			continue;
		}
		const hit = events
			.filter((e) => !e.allDay && e.memberIds.includes(a.id) && e.startAt < until && e.endAt > now)
			.sort((x, y) => x.startAt.getTime() - y.startAt.getTime())[0];
		if (hit) busy.push(`${a.name} hat um ${hm(hit.startAt, tz)} Uhr ${hit.title}`);
		else free.push(a.name);
	}
	const head = free.length
		? `Fahren kann ${free.length === 1 ? free[0] : `${free.slice(0, -1).join(', ')} oder ${free.at(-1)}`}.`
		: 'Achtung: Gerade kann niemand fahren!';
	return busy.length ? `${head} ${busy.join('. ')}.` : head;
}

/** Termine im Fenster und Überschneidungen bei derselben Person */
export function conflictsAnswer(
	events: readonly BusyEvent[],
	names: Readonly<Record<string, string>>,
	now: Date,
	minutes: number,
	tz: string
): string {
	const until = new Date(now.getTime() + minutes * 60_000);
	const soon = events
		.filter((e) => !e.allDay && e.startAt < until && e.endAt > now)
		.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
	if (!soon.length) return 'In der nächsten Zeit steht kein Termin an.';
	const clashes: string[] = [];
	for (let i = 0; i < soon.length; i++) {
		for (let j = i + 1; j < soon.length; j++) {
			const a = soon[i];
			const b = soon[j];
			if (b.startAt >= a.endAt) continue;
			const who = a.memberIds
				.filter((id) => b.memberIds.includes(id))
				.map((id) => names[id] ?? '?');
			if (who.length)
				clashes.push(`${who.join(' und ')}: ${a.title} und ${b.title} überschneiden sich`);
		}
	}
	const list = soon
		.slice(0, 3)
		.map((e) => `${hm(e.startAt, tz)} Uhr ${e.title}`)
		.join(', ');
	const head = `Gleich: ${list}.`;
	return clashes.length ? `${head} Achtung, Konflikt! ${clashes.join('. ')}.` : head;
}

// ── Vorlagen ───────────────────────────────────────────────────────────────

export type RoutineTemplate = {
	key: string;
	name: string;
	icon: string;
	phrases: string[];
	steps: RoutineStep[];
};

export const TEMPLATES: readonly RoutineTemplate[] = [
	{
		key: 'oversleep',
		name: 'Wir haben verschlafen',
		icon: '⏰',
		phrases: ['Wir haben verschlafen', 'Wir sind zu spät'],
		steps: [
			{ kind: 'say', text: 'Keine Panik – jetzt geht es ganz schnell.' },
			{
				kind: 'checklist',
				text: 'Schnell fertig',
				items: [
					'Anziehen',
					'Zähne putzen',
					'Ranzen und Turnbeutel',
					'Frühstück auf die Hand',
					'Trinkflasche'
				]
			},
			{ kind: 'drivers', minutes: 60 },
			{ kind: 'conflicts', minutes: 180, together: true },
			{
				kind: 'notify',
				text: 'Wir haben verschlafen – Schnell-fertig-Liste läuft am Tablet.',
				together: true
			}
		]
	},
	{
		key: 'leave',
		name: 'Wir fahren los',
		icon: '🚪',
		phrases: ['Wir fahren los', 'Wir gehen jetzt'],
		steps: [
			{
				kind: 'checklist',
				text: 'Vor dem Losgehen',
				items: ['Herd aus', 'Fenster zu', 'Schlüssel', 'Handy', 'Licht aus']
			},
			{ kind: 'voice', text: 'Kerzen ausgemacht' },
			{ kind: 'conflicts', minutes: 240 }
		]
	},
	{
		key: 'visit',
		name: 'Besuch kommt',
		icon: '🛎️',
		phrases: ['Gleich kommt Besuch', 'Besuch kommt'],
		steps: [
			{
				kind: 'checklist',
				text: 'Besuch kommt',
				items: ['Flur frei', 'Gästeklo checken', 'Getränke kalt stellen', 'Spielzeug wegräumen']
			},
			{ kind: 'timer', minutes: 15, text: 'Besuch' },
			{ kind: 'say', text: 'In 15 Minuten soll alles fertig sein. Los geht’s!' }
		]
	},
	{
		key: 'bedtime',
		name: 'Ab ins Bett',
		icon: '🌙',
		phrases: ['Ab ins Bett', 'Zeit fürs Bett'],
		steps: [
			{ kind: 'voice', text: 'Abendroutine starten' },
			{ kind: 'show', page: '/kiosk/ampel' },
			{ kind: 'say', text: 'Gute Nacht! Schlaft schön.' }
		]
	}
];

export function templateByKey(key: string): RoutineTemplate | null {
	return TEMPLATES.find((t) => t.key === key) ?? null;
}
