/**
 * Schichtdienst (P16): rollierendes Muster je Person („FFSSNN--“), daraus Arbeits- und
 * Schlafzeiten, Konflikte beim Bringen und Abholen, Tagschlaf-Ruhe und wer mitisst.
 * Reine Logik ohne Datenbank.
 */
import { addDays, dayNumber } from '#lib/chores/schedule.js';

export const SHIFT_CODES = ['F', 'S', 'N', 'T'] as const;
export type ShiftCode = (typeof SHIFT_CODES)[number];
export const FREE = '-';

export const SHIFT_LABELS: Record<ShiftCode, string> = {
	F: 'Frühdienst',
	S: 'Spätdienst',
	N: 'Nachtdienst',
	T: 'Tagdienst'
};
export const SHIFT_ICONS: Record<ShiftCode | typeof FREE, string> = {
	F: '🌅',
	S: '🌇',
	N: '🌙',
	T: '☀️',
	'-': '🏠'
};

export type ShiftTimes = Record<ShiftCode, { from: string; to: string }>;
export const DEFAULT_TIMES: ShiftTimes = {
	F: { from: '06:00', to: '14:00' },
	S: { from: '14:00', to: '22:00' },
	N: { from: '22:00', to: '06:00' },
	T: { from: '08:00', to: '17:00' }
};
export const MAX_PATTERN = 56;
export const DEFAULT_SLEEP_HOURS = 7;

export type ShiftPlan = {
	memberId: string;
	/** Ein Zeichen je Tag: F, S, N, T oder - (frei) */
	pattern: string;
	/** An diesem Tag gilt das erste Zeichen */
	anchorDay: string;
	times: ShiftTimes;
	sleepHours: number;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function isShiftCode(c: string): c is ShiftCode {
	return (SHIFT_CODES as readonly string[]).includes(c);
}

/**
 * Muster lesen: „F F S S N N - -“, „FFSSNN--“ oder Wörter („früh spät nacht frei“).
 * null: leer oder unbekanntes Zeichen.
 */
export function parsePattern(text: string): string | null {
	const t = text.toLowerCase().replace(/[–—_]/g, '-').trim();
	const compact = t.replace(/[\s,;/.]+/g, '');
	let out = '';
	if (/^[fsntx-]+$/.test(compact)) {
		out = compact.replace(/x/g, FREE).toUpperCase();
	} else {
		const WORDS: [RegExp, string][] = [
			[/^(früh|frueh)/, 'F'],
			[/^(spät|spaet)/, 'S'],
			[/^nacht/, 'N'],
			[/^tag/, 'T'],
			[/^(frei|-)$/, FREE]
		];
		for (const w of t.split(/[\s,;/]+/).filter(Boolean)) {
			const hit = WORDS.find(([re]) => re.test(w));
			if (!hit) return null;
			out += hit[1];
		}
	}
	return out && out.length <= MAX_PATTERN ? out : null;
}

/** Welche Schicht an `day`? null: frei oder kein Plan */
export function shiftOn(
	plan: Pick<ShiftPlan, 'pattern' | 'anchorDay'>,
	day: string
): ShiftCode | null {
	if (!plan.pattern) return null;
	const n = plan.pattern.length;
	const i = (((dayNumber(day) - dayNumber(plan.anchorDay)) % n) + n) % n;
	const c = plan.pattern[i];
	return isShiftCode(c) ? c : null;
}

const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const hm = (m: number) => {
	const x = ((m % 1440) + 1440) % 1440;
	return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};

/** Arbeits- und Schlafzeiten als Minuten relativ zu Mitternacht von `day` (auch < 0 und > 1440) */
function windows(plan: ShiftPlan, day: string) {
	const out: { kind: 'work' | 'sleep'; from: number; to: number; code: ShiftCode }[] = [];
	for (const offset of [-1, 0]) {
		const code = shiftOn(plan, addDays(day, offset));
		if (!code) continue;
		const t = plan.times[code];
		const from = minutes(t.from) + offset * 1440;
		let to = minutes(t.to) + offset * 1440;
		if (to <= from) to += 1440;
		out.push({ kind: 'work', from, to, code });
		if (code === 'N' && plan.sleepHours > 0) {
			out.push({ kind: 'sleep', from: to, to: to + plan.sleepHours * 60, code });
		}
	}
	return out;
}

/** Arbeitet oder schläft die Person um `time` an `day`? */
export function busyAt(plan: ShiftPlan, day: string, time: string): 'work' | 'sleep' | null {
	const m = minutes(time);
	const hit = windows(plan, day).find((w) => m >= w.from && m < w.to);
	return hit?.kind ?? null;
}

/** Tagschlaf nach dem Nachtdienst: bis wann? („13:00“) – null, wenn gerade nicht */
export function sleepingUntil(plan: ShiftPlan, day: string, time: string): string | null {
	const m = minutes(time);
	const w = windows(plan, day).find((x) => x.kind === 'sleep' && m >= x.from && m < x.to);
	return w ? hm(w.to) : null;
}

/** Uhrzeiten der Mahlzeiten für „isst mit?“ */
export const MEAL_TIMES = { lunch: '12:30', dinner: '18:30' } as const;

/** Isst die Person bei dieser Mahlzeit mit? (Arbeit oder Tagschlaf: nein) */
export function eatsMeal(plan: ShiftPlan | undefined, day: string, slot: string): boolean {
	if (!plan) return true;
	const time = MEAL_TIMES[slot as keyof typeof MEAL_TIMES];
	return !time || busyAt(plan, day, time) === null;
}

/** Ohne Uhrzeit: übliche Zeiten fürs Bringen und Abholen */
export const ESCORT_DEFAULT_TIMES = { bring: '07:30', pick: '16:00' } as const;

export type ShiftConflict = {
	memberId: string;
	day: string;
	kind: 'bring' | 'pick';
	time: string;
	escortId: string;
	why: 'work' | 'sleep';
	code: ShiftCode;
	/** Wer könnte stattdessen? (Eltern ohne Schicht zu der Zeit) */
	suggestion: string | null;
};

/**
 * Bringen/Abholen, das in eine Schicht oder den Tagschlaf danach fällt – mit Vorschlag,
 * wer stattdessen kann.
 */
export function shiftConflicts(
	entries: {
		memberId: string;
		day: string;
		kind: 'bring' | 'pick';
		time: string;
		escortId: string | null;
		status: string;
	}[],
	plans: ShiftPlan[],
	adults: string[],
	away: (id: string, day: string) => boolean = () => false
): ShiftConflict[] {
	const out: ShiftConflict[] = [];
	for (const e of entries) {
		if (!e.escortId || (e.status !== 'planned' && e.status !== 'taken')) continue;
		const plan = plans.find((p) => p.memberId === e.escortId);
		if (!plan) continue;
		const time = e.time || ESCORT_DEFAULT_TIMES[e.kind];
		const why = busyAt(plan, e.day, time);
		if (!why) continue;
		const code = windows(plan, e.day).find((w) => minutes(time) >= w.from && minutes(time) < w.to)
			?.code as ShiftCode;
		const suggestion =
			adults.find((id) => {
				if (id === e.escortId || away(id, e.day)) return false;
				const other = plans.find((p) => p.memberId === id);
				return !other || !busyAt(other, e.day, time);
			}) ?? null;
		out.push({ ...e, time, escortId: e.escortId, why, code, suggestion });
	}
	return out;
}

/** Uhrzeiten aus dem Formular; ungültige fallen auf die Standardzeit zurück */
export function parseTimes(read: (name: string) => string): ShiftTimes {
	const out = { ...DEFAULT_TIMES };
	for (const code of SHIFT_CODES) {
		const from = read(`${code}from`);
		const to = read(`${code}to`);
		out[code] = {
			from: TIME.test(from) ? from : DEFAULT_TIMES[code].from,
			to: TIME.test(to) ? to : DEFAULT_TIMES[code].to
		};
	}
	return out;
}

/** „Papa schläft bis 13:00 – bitte leise“ */
export function sleepLine(names: string[], until: string): string {
	const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names.at(-1)}` : names[0];
	return `${who} ${names.length > 1 ? 'schlafen' : 'schläft'} bis ${until} – bitte leise`;
}

// ── Dienstplan-Foto (P16): Claude liest die Schichten, FamHub findet das Muster ─────

export const SHIFT_PHOTO_SYSTEM =
	'Du liest Dienstpläne (Foto oder PDF) für eine Familien-App. Antworte nur mit JSON nach dem Schema. Erfinde nichts: Tage, die du nicht sicher lesen kannst, lässt du weg.';

export const SHIFT_PHOTO_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: ['readable', 'days', 'times'],
	properties: {
		readable: { type: 'boolean' },
		days: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['date', 'code'],
				properties: {
					date: { type: 'string', description: 'JJJJ-MM-TT' },
					code: { type: 'string', enum: ['F', 'S', 'N', 'T', '-'] }
				}
			}
		},
		times: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['code', 'from', 'to'],
				properties: {
					code: { type: 'string', enum: ['F', 'S', 'N', 'T'] },
					from: { type: 'string', description: 'HH:MM' },
					to: { type: 'string', description: 'HH:MM' }
				}
			}
		}
	}
} as const;

export function shiftPhotoPrompt(today: string, name: string): string {
	return [
		`Heute ist ${today}. Lies aus dem Dienstplan die Schichten von ${name}.`,
		'Ordne jede Schicht einem Kürzel zu: F = Frühdienst, S = Spätdienst, N = Nachtdienst, T = Tagdienst/Normaldienst, - = frei (auch Urlaub, Ruhetag, „X“).',
		'Gib jeden lesbaren Tag mit Datum an (Jahr aus dem Plan, sonst das passende zu heute).',
		'Stehen Uhrzeiten für die Schichten im Plan, gib sie unter times an.',
		'Ist kein Dienstplan zu erkennen, setze readable auf false.'
	].join('\n');
}

export const MAX_PHOTO_DAYS = 62;

export type ShiftSuggestion = {
	pattern: string;
	anchorDay: string;
	times: ShiftTimes;
	/** Wie viele Tage gelesen wurden */
	days: number;
	/** Wiederholt sich das Muster im Plan mindestens zweimal? */
	repeats: boolean;
};

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Antwort von Claude prüfen und daraus ein rollierendes Muster machen: die kürzeste Folge,
 * die sich im Plan mindestens zweimal wiederholt; sonst der ganze gelesene Zeitraum.
 * null: nichts Verwertbares.
 */
export function suggestFromAnswer(answer: unknown): ShiftSuggestion | null {
	if (!answer || typeof answer !== 'object') return null;
	const a = answer as { readable?: unknown; days?: unknown; times?: unknown };
	if (a.readable !== true || !Array.isArray(a.days)) return null;
	const byDay = new Map<string, string>();
	for (const d of a.days as { date?: unknown; code?: unknown }[]) {
		if (typeof d?.date !== 'string' || !DAY_RE.test(d.date)) continue;
		if (typeof d.code !== 'string' || !/^[FSNT-]$/.test(d.code)) continue;
		byDay.set(d.date, d.code);
	}
	const sorted = [...byDay.keys()].sort();
	if (!sorted.length) return null;
	const first = sorted[0];
	const span = Math.min(dayNumber(sorted.at(-1)!) - dayNumber(first) + 1, MAX_PHOTO_DAYS);
	// Lücken im Plan gelten als frei
	const seq = Array.from({ length: span }, (_, i) => byDay.get(addDays(first, i)) ?? FREE);
	let period = span;
	for (let p = 1; p * 2 <= span; p++) {
		if (seq.every((c, i) => c === seq[i % p])) {
			period = p;
			break;
		}
	}
	const times = { ...DEFAULT_TIMES };
	if (Array.isArray(a.times)) {
		for (const t of a.times as { code?: unknown; from?: unknown; to?: unknown }[]) {
			const from = typeof t?.from === 'string' ? t.from.padStart(5, '0') : '';
			const to = typeof t?.to === 'string' ? t.to.padStart(5, '0') : '';
			if (typeof t?.code === 'string' && isShiftCode(t.code) && TIME.test(from) && TIME.test(to)) {
				times[t.code] = { from, to };
			}
		}
	}
	return {
		pattern: seq.slice(0, period).join(''),
		anchorDay: first,
		times,
		days: span,
		repeats: period < span
	};
}
