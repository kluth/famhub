/**
 * Gesundheit im Jahreslauf (P20a): Hausapotheke, Behandlungspläne mit Tagesmuster und die
 * Frage „Darf Ben wieder in die Schule?“. Reine Logik.
 */
import { addDays } from './chores/schedule.js';

// ---------------------------------------------------------------------------
// Behandlungspläne: „Tag 1 und 8–10“

export const MAX_PATTERN_DAY = 60;

/** „1, 8-10“ → [1, 8, 9, 10]; leer → []; Unsinn → null */
export function parseDayPattern(text: string): number[] | null {
	const value = text.trim();
	if (!value) return [];
	const days = new Set<number>();
	for (const part of value.split(/\s*(?:,|;|\bund\b|\+)\s*/i)) {
		if (!part) continue;
		const m = /^(?:tag\s*)?(\d{1,2})(?:\s*(?:-|–|bis)\s*(\d{1,2}))?$/i.exec(part);
		if (!m) return null;
		const from = Number(m[1]);
		const to = m[2] ? Number(m[2]) : from;
		if (from < 1 || to < from || to > MAX_PATTERN_DAY) return null;
		for (let d = from; d <= to; d++) days.add(d);
	}
	return [...days].sort((a, b) => a - b);
}

/** [1, 8, 9, 10] → „1, 8–10“ */
export function formatDayPattern(days: number[]): string {
	const parts: string[] = [];
	let i = 0;
	while (i < days.length) {
		let j = i;
		while (j + 1 < days.length && days[j + 1] === days[j] + 1) j++;
		parts.push(
			j > i + 1 ? `${days[i]}–${days[j]}` : j === i + 1 ? `${days[i]}, ${days[j]}` : `${days[i]}`
		);
		i = j + 1;
	}
	return parts.join(', ');
}

/** Behandlungstag (1 = Starttag) */
export function treatmentDay(startOn: string, day: string): number {
	const ms = Date.parse(`${day}T12:00:00Z`) - Date.parse(`${startOn}T12:00:00Z`);
	return Math.round(ms / 86_400_000) + 1;
}

/** Letzter Tag des Musters als Datum */
export function patternEnd(startOn: string, days: number[]): string | null {
	return days.length ? addDays(startOn, days[days.length - 1] - 1) : null;
}

export type TreatmentTemplate = {
	key: string;
	label: string;
	name: string;
	pattern: string;
	times: string;
	note: string;
};

/** Vorlagen – nur ein Gerüst: was wirklich gilt, steht auf dem Beipackzettel */
export const TREATMENT_TEMPLATES: TreatmentTemplate[] = [
	{
		key: 'lice',
		label: '🪮 Läuse',
		name: 'Läusemittel',
		pattern: '1, 9',
		times: '19:00',
		note: 'Zweite Behandlung an Tag 8–10. Dazwischen nass auskämmen (Tag 5, 13, 17).'
	},
	{
		key: 'comb',
		label: '🪮 Auskämmen',
		name: 'Nass auskämmen',
		pattern: '1, 5, 9, 13, 17',
		times: '19:00',
		note: 'Mit Läusekamm und Pflegespülung, Strähne für Strähne.'
	},
	{
		key: 'worms',
		label: '🪱 Wurmkur',
		name: 'Wurmkur',
		pattern: '1, 15',
		times: '08:00',
		note: 'Ganze Familie mitbehandeln, wenn die Ärztin es sagt.'
	},
	{
		key: 'antibiotic',
		label: '💊 Antibiotikum',
		name: 'Antibiotikum',
		pattern: '1–7',
		times: '08:00, 20:00',
		note: 'Bis zum Ende nehmen, auch wenn es schon besser ist.'
	}
];

// ---------------------------------------------------------------------------
// Hausapotheke

/** So lange vorher warnt FamHub vor dem Ablaufdatum */
export const CABINET_SOON_DAYS = 30;
export const CABINET_MAX = 120;

export type CabinetLike = {
	name: string;
	expiresOn: string | null;
	openedOn: string | null;
	/** Nach dem Anbruch so viele Tage haltbar */
	openDays: number | null;
	low: boolean;
};

export type CabinetState = 'expired' | 'soon' | 'low' | 'ok';

/** Wirklich gültig bis: Ablaufdatum oder Anbruch + Haltbarkeit, was früher kommt */
export function cabinetExpiry(item: CabinetLike): string | null {
	const opened = item.openedOn && item.openDays ? addDays(item.openedOn, item.openDays) : null;
	if (!opened) return item.expiresOn;
	if (!item.expiresOn) return opened;
	return opened < item.expiresOn ? opened : item.expiresOn;
}

export function cabinetState(item: CabinetLike, today: string): CabinetState {
	const until = cabinetExpiry(item);
	if (until && until < today) return 'expired';
	if (until && until <= addDays(today, CABINET_SOON_DAYS)) return 'soon';
	if (item.low) return 'low';
	return 'ok';
}

export const CABINET_TEXT: Record<CabinetState, string> = {
	expired: 'abgelaufen – entsorgen',
	soon: 'läuft bald ab',
	low: 'fast leer',
	ok: 'in Ordnung'
};

/** Grundausstattung als Merkhilfe (Vorschläge beim Anlegen) */
export const CABINET_SUGGESTIONS = [
	'Fiebersaft',
	'Fieberzäpfchen',
	'Fieberthermometer',
	'Pflaster',
	'Wundspray',
	'Elektrolyt-Pulver',
	'Nasenspray für Kinder',
	'Kühlpack',
	'Zeckenkarte',
	'Sonnencreme'
];

const fold = (s: string) =>
	s
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/ß/g, 'ss');

/** „Haben wir noch Fiebersaft?“ – passende Einträge (Teilwort genügt) */
export function findInCabinet<T extends CabinetLike>(items: T[], query: string): T[] {
	const q = fold(query)
		.replace(/[^a-z0-9 ]/g, ' ')
		.trim();
	if (!q) return [];
	const words = q.split(/\s+/).filter((w) => w.length >= 3);
	return items.filter((i) => {
		const name = fold(i.name);
		return name.includes(q) || words.some((w) => name.includes(w) || w.includes(name));
	});
}

// ---------------------------------------------------------------------------
// „Darf Ben wieder in die Schule?“

export type BackRules = {
	/** Stunden fieberfrei (übliches Merkblatt: 24) */
	feverHours: number;
	/** Stunden ohne Erbrechen und Durchfall (üblich: 48) */
	stomachHours: number;
};

export const DEFAULT_BACK_RULES: BackRules = { feverHours: 24, stomachHours: 48 };
export const FEVER_FROM = 380;

export type SymptomLike = { at: string | Date; temperature: number | null; text: string | null };

export type BackAnswer =
	| { state: 'unknown' }
	| { state: 'ok'; reason: string }
	| { state: 'wait'; until: string; reason: string }
	| { state: 'doctor'; reason: string };

const STOMACH = /erbroch|ubergeb|brech|kotz|durchfall|magen-darm|magen darm/;
const LICE = /laus|lause|nisse/;
const DOCTOR =
	/scharlach|windpocken|masern|mumps|keuchhusten|bindehaut|hand-fuss-mund|hand fuss mund|ringelroteln|krätze|kratze|impetigo|borkenflechte/;

/** Nur was die letzten zwei Wochen betrifft */
export const BACK_LOOKBACK_DAYS = 14;

/**
 * Aus den Einträgen im Fieber- und Beschwerdeprotokoll und den Regeln eurer Schule: darf das
 * Kind wieder hin? Läuse: nach der ersten Behandlung ja. Meldepflichtige Krankheiten: ärztliches
 * OK nötig.
 */
export function backToSchool(
	notes: SymptomLike[],
	now: Date,
	rules: BackRules = DEFAULT_BACK_RULES,
	liceTreated = false
): BackAnswer {
	const since = now.getTime() - BACK_LOOKBACK_DAYS * 86_400_000;
	const recent = notes
		.map((n) => ({ ...n, ms: new Date(n.at).getTime(), t: fold(n.text ?? '') }))
		.filter((n) => n.ms >= since && n.ms <= now.getTime());
	if (!recent.length) return { state: 'unknown' };
	const doctor = recent.find((n) => DOCTOR.test(n.t));
	if (doctor) {
		return {
			state: 'doctor',
			reason: `„${doctor.text}“ – dafür braucht die Schule meist ein ärztliches OK.`
		};
	}
	const waits: { until: number; reason: string }[] = [];
	const lastFever = Math.max(
		0,
		...recent
			.filter((n) => (n.temperature ?? 0) >= FEVER_FROM || /fieber/.test(n.t))
			.filter((n) => !(n.temperature !== null && n.temperature < FEVER_FROM))
			.map((n) => n.ms)
	);
	if (lastFever) {
		waits.push({
			until: lastFever + rules.feverHours * 3_600_000,
			reason: `${rules.feverHours} Stunden ohne Fieber`
		});
	}
	const lastStomach = Math.max(0, ...recent.filter((n) => STOMACH.test(n.t)).map((n) => n.ms));
	if (lastStomach) {
		waits.push({
			until: lastStomach + rules.stomachHours * 3_600_000,
			reason: `${rules.stomachHours} Stunden ohne Erbrechen und Durchfall`
		});
	}
	const lice = recent.some((n) => LICE.test(n.t));
	if (lice && !liceTreated) {
		return {
			state: 'doctor',
			reason: 'Läuse: nach der ersten Behandlung darf das Kind wieder hin.'
		};
	}
	const pending = waits.filter((w) => w.until > now.getTime()).sort((a, b) => b.until - a.until);
	if (pending.length) {
		return {
			state: 'wait',
			until: new Date(pending[0].until).toISOString(),
			reason: pending[0].reason
		};
	}
	if (!waits.length && !lice) return { state: 'unknown' };
	return {
		state: 'ok',
		reason: lice
			? 'Läuse sind behandelt.'
			: waits.map((w) => w.reason).join(' und ') + ' – geschafft.'
	};
}

// ---------------------------------------------------------------------------
// Antworten fürs Tablet

const dayWords = (day: string, today: string) => {
	if (day === today) return 'heute';
	if (day === addDays(today, 1)) return 'morgen';
	return `am ${day.slice(8, 10)}.${day.slice(5, 7)}.`;
};

/** „Haben wir noch Fiebersaft?“ – oder ohne Suchwort: was abgelaufen, bald fällig oder leer ist */
export function cabinetAnswer(items: CabinetLike[], query: string, today: string): string {
	if (!query) {
		if (!items.length) return 'In der Hausapotheke ist noch nichts eingetragen.';
		const bad = items.map((i) => ({ i, st: cabinetState(i, today) })).filter((x) => x.st !== 'ok');
		if (!bad.length)
			return `In der Hausapotheke ist alles in Ordnung – ${items.length} ${items.length === 1 ? 'Sache' : 'Sachen'}.`;
		return (
			bad
				.slice(0, 5)
				.map((x) => `${x.i.name}: ${CABINET_TEXT[x.st]}`)
				.join('. ') + '.'
		);
	}
	const found = findInCabinet(items, query);
	if (!found.length) {
		return items.length
			? `${query.charAt(0).toUpperCase()}${query.slice(1)} steht nicht in der Hausapotheke.`
			: 'In der Hausapotheke ist noch nichts eingetragen.';
	}
	return (
		found
			.slice(0, 3)
			.map((i) => {
				const st = cabinetState(i, today);
				const until = cabinetExpiry(i);
				const when = until
					? ` – haltbar bis ${until.slice(8, 10)}.${until.slice(5, 7)}.${until.slice(0, 4)}`
					: '';
				if (st === 'expired') return `${i.name} ist abgelaufen – bitte entsorgen und neu kaufen`;
				if (st === 'low') return `${i.name} ist fast leer`;
				return `Ja, ${i.name} ist da${when}`;
			})
			.join('. ') + '.'
	);
}

export function backAnswer(
	name: string,
	answer: BackAnswer,
	local: (iso: string) => { day: string; time: string },
	today: string
): string {
	if (answer.state === 'unknown') {
		return `Zu ${name} steht in den letzten zwei Wochen nichts zu Fieber oder Magen-Darm im Protokoll.`;
	}
	if (answer.state === 'doctor') return `${name}: ${answer.reason}`;
	if (answer.state === 'ok') return `Ja, ${name} darf wieder hin. ${answer.reason}`;
	const at = local(answer.until);
	return `Noch nicht: ${answer.reason}. Frühestens ${dayWords(at.day, today)} um ${at.time} Uhr.`;
}
