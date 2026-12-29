/**
 * Gesundheit (rein, ohne Server): Pollenflug vom DWD, UV-Index, Vorsorge-Untersuchungen,
 * Medikamente und die Nummern für den Babysitter.
 */
import { addDays } from './chores/schedule.js';
import { treatmentDay } from './pharmacy.js';

// ── Pollen (DWD Pollenflug-Gefahrenindex) ────────────────────────────────────────────────────

export const POLLEN_TYPES = [
	{ key: 'Hasel', label: 'Hasel' },
	{ key: 'Erle', label: 'Erle' },
	{ key: 'Esche', label: 'Esche' },
	{ key: 'Birke', label: 'Birke' },
	{ key: 'Graeser', label: 'Gräser' },
	{ key: 'Roggen', label: 'Roggen' },
	{ key: 'Beifuss', label: 'Beifuß' },
	{ key: 'Ambrosia', label: 'Ambrosia' }
] as const;

export type PollenType = (typeof POLLEN_TYPES)[number]['key'];

export function isPollenType(v: string): v is PollenType {
	return POLLEN_TYPES.some((p) => p.key === v);
}

export function pollenLabel(key: string): string {
	return POLLEN_TYPES.find((p) => p.key === key)?.label ?? key;
}

/**
 * Vorhersagegebiete des DWD (Teilregion, sonst Region) – so stehen sie in s31fg.json.
 * Zuordnung zum Bundesland für den Vorschlag in den Einstellungen.
 */
export const POLLEN_REGIONS: { id: number; name: string; states: string[] }[] = [
	{
		id: 11,
		name: 'Schleswig-Holstein und Hamburg: Inseln und Marschen',
		states: ['DE-SH', 'DE-HH']
	},
	{ id: 12, name: 'Schleswig-Holstein und Hamburg: Geest', states: ['DE-SH', 'DE-HH'] },
	{ id: 20, name: 'Mecklenburg-Vorpommern', states: ['DE-MV'] },
	{
		id: 31,
		name: 'Niedersachsen und Bremen: Westliches Niedersachsen/Bremen',
		states: ['DE-NI', 'DE-HB']
	},
	{ id: 32, name: 'Niedersachsen und Bremen: Östliches Niedersachsen', states: ['DE-NI', 'DE-HB'] },
	{ id: 41, name: 'Nordrhein-Westfalen: Rheinisch-Westfälisches Tiefland', states: ['DE-NW'] },
	{ id: 42, name: 'Nordrhein-Westfalen: Ostwestfalen', states: ['DE-NW'] },
	{ id: 43, name: 'Nordrhein-Westfalen: Mittelgebirge', states: ['DE-NW'] },
	{ id: 50, name: 'Brandenburg und Berlin', states: ['DE-BB', 'DE-BE'] },
	{ id: 61, name: 'Sachsen-Anhalt: Tiefland', states: ['DE-ST'] },
	{ id: 62, name: 'Sachsen-Anhalt: Harz', states: ['DE-ST'] },
	{ id: 71, name: 'Thüringen: Tiefland', states: ['DE-TH'] },
	{ id: 72, name: 'Thüringen: Mittelgebirge', states: ['DE-TH'] },
	{ id: 81, name: 'Sachsen: Tiefland', states: ['DE-SN'] },
	{ id: 82, name: 'Sachsen: Mittelgebirge', states: ['DE-SN'] },
	{ id: 91, name: 'Hessen: Nordhessen und hessisches Mittelgebirge', states: ['DE-HE'] },
	{ id: 92, name: 'Hessen: Rhein-Main', states: ['DE-HE'] },
	{
		id: 101,
		name: 'Rheinland-Pfalz und Saarland: Rhein, Pfalz, Nahe und Mosel',
		states: ['DE-RP']
	},
	{
		id: 102,
		name: 'Rheinland-Pfalz und Saarland: Mittelgebirge Rheinland-Pfalz',
		states: ['DE-RP']
	},
	{ id: 103, name: 'Rheinland-Pfalz und Saarland: Saarland', states: ['DE-SL'] },
	{ id: 111, name: 'Baden-Württemberg: Oberrhein und unteres Neckartal', states: ['DE-BW'] },
	{
		id: 112,
		name: 'Baden-Württemberg: Hohenlohe, mittlerer Neckar, Oberschwaben',
		states: ['DE-BW']
	},
	{ id: 113, name: 'Baden-Württemberg: Mittelgebirge', states: ['DE-BW'] },
	{ id: 121, name: 'Bayern: Allgäu, Oberbayern, Bayerischer Wald', states: ['DE-BY'] },
	{ id: 122, name: 'Bayern: Donauniederungen', states: ['DE-BY'] },
	{ id: 123, name: 'Bayern: nördlich der Donau', states: ['DE-BY'] },
	{ id: 124, name: 'Bayern: Mainfranken', states: ['DE-BY'] }
];

export function pollenRegionName(id: number | null): string | null {
	return POLLEN_REGIONS.find((r) => r.id === id)?.name ?? null;
}

/** Gebiete im Bundesland zuerst (für die Auswahl) */
export function regionsFor(state: string | null) {
	const mine = POLLEN_REGIONS.filter((r) => state && r.states.includes(state));
	return { mine, others: POLLEN_REGIONS.filter((r) => !mine.includes(r)) };
}

/** DWD-Stufe „0“ … „3“ mit Zwischenstufen („1-2“) als Zahl 0 … 3 in halben Schritten */
export function pollenLevel(value: unknown): number | null {
	if (typeof value !== 'string') return null;
	const m = /^([0-3])(?:-([0-3]))?$/.exec(value.trim());
	if (!m) return null;
	return m[2] === undefined ? Number(m[1]) : (Number(m[1]) + Number(m[2])) / 2;
}

export function levelWord(level: number): string {
	if (level >= 3) return 'stark';
	if (level >= 2.5) return 'mittel bis stark';
	if (level >= 2) return 'mittel';
	if (level >= 1.5) return 'schwach bis mittel';
	if (level >= 1) return 'schwach';
	return 'kaum';
}

export type PollenDay = Partial<Record<PollenType, number>>;
export type PollenForecast = {
	/** Ausgabetag (YYYY-MM-DD) – „today“ in der Datei bezieht sich auf diesen Tag */
	issued: string | null;
	updated: string | null;
	days: [PollenDay, PollenDay, PollenDay];
};

type DwdPollen = {
	last_update?: string;
	content?: {
		region_id?: number;
		partregion_id?: number;
		Pollen?: Record<string, { today?: string; tomorrow?: string; dayafter_to?: string }>;
	}[];
};

/** Vorhersage für ein Gebiet aus der DWD-Datei (null: Gebiet fehlt oder Datei kaputt) */
export function parsePollen(json: unknown, regionId: number): PollenForecast | null {
	const d = json as DwdPollen;
	if (!d || !Array.isArray(d.content)) return null;
	const area = d.content.find(
		(c) => (c.partregion_id && c.partregion_id > 0 ? c.partregion_id : c.region_id) === regionId
	);
	if (!area?.Pollen) return null;
	const days: [PollenDay, PollenDay, PollenDay] = [{}, {}, {}];
	for (const [key, v] of Object.entries(area.Pollen)) {
		if (!isPollenType(key)) continue;
		[v?.today, v?.tomorrow, v?.dayafter_to].forEach((value, i) => {
			const level = pollenLevel(value);
			if (level !== null) days[i][key] = level;
		});
	}
	const updated = typeof d.last_update === 'string' ? d.last_update : null;
	const issued = updated && /^\d{4}-\d{2}-\d{2}/.test(updated) ? updated.slice(0, 10) : null;
	return { issued, updated, days };
}

/**
 * Heute und morgen aus Sicht von `today`: Der DWD gibt um 11 Uhr aus, vorher gilt noch die
 * Datei von gestern – dann ist deren „morgen“ unser heute. Ältere Dateien taugen nicht.
 */
export function pollenDays(f: PollenForecast, today: string) {
	if (!f.issued) return null;
	const offset = Math.round(
		(Date.parse(`${today}T00:00:00Z`) - Date.parse(`${f.issued}T00:00:00Z`)) / 86_400_000
	);
	if (offset < 0 || offset > 1) return null;
	return { today: f.days[offset], tomorrow: f.days[offset + 1] };
}

/** Belastung für eine Person: höchste Stufe ihrer Pollen, mit den Arten ab „mittel“ */
export function pollenFor(day: PollenDay, allergies: readonly string[]) {
	const hits = allergies
		.filter(isPollenType)
		.map((key) => ({ key, level: day[key] ?? 0 }))
		.filter((h) => h.level > 0)
		.sort((a, b) => b.level - a.level);
	return { max: hits[0]?.level ?? 0, hits };
}

/** „Birke stark, Erle mittel“ */
export function pollenText(hits: { key: string; level: number }[]): string {
	return hits
		.filter((h) => h.level >= 1.5)
		.map((h) => `${pollenLabel(h.key)} ${levelWord(h.level)}`)
		.join(', ');
}

// ── UV-Index ──────────────────────────────────────────────────────────────────────────────────

/** Einstufung wie beim Bundesamt für Strahlenschutz */
export function uvWord(index: number): string {
	if (index >= 11) return 'extrem';
	if (index >= 8) return 'sehr hoch';
	if (index >= 6) return 'hoch';
	if (index >= 3) return 'mittel';
	return 'niedrig';
}

// ── Vorsorge (U-Untersuchungen nach Kinder-Richtlinie, J1 nach JGU-Richtlinie) ─────────────

type Point = { unit: 'day' | 'week' | 'month' | 'year'; n: number };

export type Checkup = {
	code: string;
	/** Zeitraum laut Richtlinie, wie er im gelben Heft steht */
	period: string;
	from: Point;
	to: Point;
	tolFrom: Point;
	tolTo: Point;
};

const d = (n: number): Point => ({ unit: 'day', n });
const w = (n: number): Point => ({ unit: 'week', n });
const m = (n: number): Point => ({ unit: 'month', n });
const y = (n: number): Point => ({ unit: 'year', n });

/**
 * Zeiträume und Toleranzgrenzen aus § 2 der Kinder-Richtlinie (Fassung vom 18.06.2026) und der
 * Jugendgesundheitsuntersuchungs-Richtlinie (J1: 13 bis 14 Jahre, 12 Monate Toleranz).
 * „4. Lebensmonat“ beginnt mit drei vollen Monaten; „4 ½“ heißt bis zur Mitte des 5. Monats.
 */
export const CHECKUPS: Checkup[] = [
	{
		code: 'U1',
		period: 'gleich nach der Geburt',
		from: d(1),
		to: d(1),
		tolFrom: d(1),
		tolTo: d(1)
	},
	{ code: 'U2', period: '3.–10. Lebenstag', from: d(3), to: d(10), tolFrom: d(3), tolTo: d(14) },
	{ code: 'U3', period: '4.–5. Lebenswoche', from: w(4), to: w(5), tolFrom: w(3), tolTo: w(8) },
	{ code: 'U4', period: '3.–4. Lebensmonat', from: m(3), to: m(4), tolFrom: m(2), tolTo: m(4.5) },
	{ code: 'U5', period: '6.–7. Lebensmonat', from: m(6), to: m(7), tolFrom: m(5), tolTo: m(8) },
	{
		code: 'U6',
		period: '10.–12. Lebensmonat',
		from: m(10),
		to: m(12),
		tolFrom: m(9),
		tolTo: m(14)
	},
	{
		code: 'U7',
		period: '21.–24. Lebensmonat',
		from: m(21),
		to: m(24),
		tolFrom: m(20),
		tolTo: m(27)
	},
	{
		code: 'U7a',
		period: '34.–36. Lebensmonat',
		from: m(34),
		to: m(36),
		tolFrom: m(33),
		tolTo: m(38)
	},
	{
		code: 'U8',
		period: '46.–48. Lebensmonat',
		from: m(46),
		to: m(48),
		tolFrom: m(43),
		tolTo: m(50)
	},
	{
		code: 'U9',
		period: '60.–64. Lebensmonat',
		from: m(60),
		to: m(64),
		tolFrom: m(58),
		tolTo: m(66)
	},
	{ code: 'J1', period: '13–14 Jahre', from: y(13), to: y(14), tolFrom: y(12), tolTo: y(15) }
];

/** Datum + volle Monate (31. Jan + 1 Monat → 28./29. Feb) */
export function addMonths(day: string, months: number): string {
	const [yy, mm, dd] = day.split('-').map(Number);
	const target = new Date(Date.UTC(yy, mm - 1 + months, 1));
	const last = new Date(
		Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
	).getUTCDate();
	target.setUTCDate(Math.min(dd, last));
	return target.toISOString().slice(0, 10);
}

/** Erster bzw. letzter Tag eines Lebenstags/-woche/-monats; Jahre = Geburtstage */
function startOf(birth: string, p: Point): string {
	if (p.unit === 'day') return addDays(birth, p.n - 1);
	if (p.unit === 'week') return addDays(birth, 7 * (p.n - 1));
	if (p.unit === 'year') return addMonths(birth, 12 * p.n);
	return addMonths(birth, p.n - 1);
}

function endOf(birth: string, p: Point): string {
	if (p.unit === 'day') return addDays(birth, p.n - 1);
	if (p.unit === 'week') return addDays(birth, 7 * p.n - 1);
	if (p.unit === 'year') return addDays(addMonths(birth, 12 * p.n), -1);
	const whole = Math.floor(p.n);
	const end = addMonths(birth, whole);
	return addDays(p.n > whole ? addDays(end, 15) : end, -1);
}

export type CheckupState = 'done' | 'upcoming' | 'due' | 'grace' | 'missed';

export type CheckupView = {
	code: string;
	period: string;
	from: string;
	to: string;
	tolFrom: string;
	tolTo: string;
	state: CheckupState;
	doneOn: string | null;
};

/** Alle Vorsorge-Termine eines Kindes mit Stand am Tag `today` */
export function checkupPlan(
	birth: string,
	done: Record<string, string | null>,
	today: string
): CheckupView[] {
	return CHECKUPS.map((c) => {
		const v = {
			code: c.code,
			period: c.period,
			from: startOf(birth, c.from),
			to: endOf(birth, c.to),
			tolFrom: startOf(birth, c.tolFrom),
			tolTo: endOf(birth, c.tolTo)
		};
		const doneOn = c.code in done ? (done[c.code] ?? v.from) : null;
		let state: CheckupState;
		if (c.code in done) state = 'done';
		else if (today < v.tolFrom) state = 'upcoming';
		else if (today >= v.from && today <= v.to) state = 'due';
		else if (today <= v.tolTo) state = 'grace';
		else state = 'missed';
		return { ...v, state, doneOn };
	});
}

/** Was gerade ansteht: fällig, in der Toleranz, oder in den nächsten `ahead` Tagen */
export function nextCheckup(plan: CheckupView[], today: string, ahead = 30) {
	return (
		plan.find((c) => c.state === 'due' || c.state === 'grace') ??
		plan.find((c) => c.state === 'upcoming' && c.tolFrom <= addDays(today, ahead)) ??
		null
	);
}

// ── Impfungen ─────────────────────────────────────────────────────────────────────────────────

/** Häufige Einträge zum schnellen Auswählen; der Plan selbst kommt vom Kinderarzt */
export const VACCINE_SUGGESTIONS = [
	'6-fach (Tetanus, Diphtherie, Keuchhusten, Polio, Hib, Hepatitis B)',
	'Pneumokokken',
	'Rotaviren',
	'Meningokokken B',
	'Meningokokken C',
	'Masern, Mumps, Röteln',
	'Windpocken',
	'HPV',
	'Tetanus, Diphtherie, Keuchhusten (Auffrischung)',
	'Grippe',
	'COVID-19',
	'FSME (Zecken)'
];

/** Impfung erinnern: zwei Wochen vorher und am Tag selbst */
export const VACCINE_REMIND_DAYS = 14;

// ── Medikamente ───────────────────────────────────────────────────────────────────────────────

export const MAX_MEDICATIONS = 30;
export const MAX_DOSE_TIMES = 8;
/** So lange nach der Uhrzeit fragt FamHub nach, ob die Dosis gegeben wurde */
export const DOSE_REMIND_AFTER_MIN = 15;
/** Eine Dosis gilt als „jetzt dran“ so lange vorher und nachher */
export const DOSE_WINDOW_BEFORE_MIN = 30;
export const DOSE_WINDOW_AFTER_MIN = 120;

export type MedicationLike = {
	id: string;
	memberId: string;
	name: string;
	dose: string | null;
	times: string[];
	startOn: string;
	endOn: string | null;
	asNeeded: boolean;
	/** Behandlungstage (1 = Starttag), leer: jeden Tag (P20) */
	days?: number[];
};

export type DoseLike = { medicationId: string; day: string; time: string; givenAt: Date | string };

/** Läuft die Einnahme an diesem Tag? */
export function activeOn(m: MedicationLike, day: string): boolean {
	if (!(m.startOn <= day && (!m.endOn || m.endOn >= day))) return false;
	return !m.days?.length || m.days.includes(treatmentDay(m.startOn, day));
}

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

export type DoseSlot = {
	medicationId: string;
	memberId: string;
	name: string;
	dose: string | null;
	time: string;
	given: boolean;
	/** Minuten bis zur Uhrzeit (negativ: vorbei) */
	inMinutes: number;
};

/** Feste Einnahmezeiten heute mit Stand (ohne „bei Bedarf“) */
export function doseSlots(
	meds: MedicationLike[],
	doses: DoseLike[],
	day: string,
	nowHm: string
): DoseSlot[] {
	const now = toMin(nowHm);
	return meds
		.filter((m) => !m.asNeeded && activeOn(m, day))
		.flatMap((m) =>
			m.times.map((time) => ({
				medicationId: m.id,
				memberId: m.memberId,
				name: m.name,
				dose: m.dose,
				time,
				given: doses.some((d) => d.medicationId === m.id && d.day === day && d.time === time),
				inMinutes: toMin(time) - now
			}))
		)
		.sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name));
}

/** Uhrzeiten aus dem Formular: „8:00, 13:00 und 20 Uhr“ → ['08:00', '13:00', '20:00'] */
export function parseTimes(text: string): string[] | null {
	const parts = text
		.split(/[,;/]|\bund\b|\s+(?=\d)/)
		.map((p) => p.replace(/uhr/i, '').trim())
		.filter(Boolean);
	const out: string[] = [];
	for (const p of parts) {
		const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(p);
		if (!m) return null;
		const h = Number(m[1]);
		const min = Number(m[2] ?? 0);
		if (h > 23 || min > 59) return null;
		out.push(`${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`);
	}
	return [...new Set(out)].sort();
}

// ── Babysitter ────────────────────────────────────────────────────────────────────────────────

/**
 * Giftinformationszentren laut Bundesinstitut für Risikobewertung (Stand 22.07.2026).
 * `states`: Zuständigkeit, soweit das BfR sie nennt; `near`: naheliegender Vorschlag, wo nicht.
 */
export const POISON_CENTRES = [
	{
		key: 'berlin',
		name: 'Giftnotruf Berlin',
		phone: '030 19240',
		states: [],
		near: ['DE-BE', 'DE-BB']
	},
	{ key: 'bonn', name: 'Giftnotruf Bonn', phone: '0228 19240', states: [], near: ['DE-NW'] },
	{
		key: 'erfurt',
		name: 'Giftnotruf Erfurt',
		phone: '0361 730730',
		states: ['DE-MV', 'DE-SN', 'DE-ST', 'DE-TH'],
		near: []
	},
	{
		key: 'freiburg',
		name: 'Giftnotruf Freiburg',
		phone: '0761 19240',
		states: [],
		near: ['DE-BW']
	},
	{
		key: 'goettingen',
		name: 'Giftnotruf Göttingen (GIZ-Nord)',
		phone: '0551 19240',
		states: ['DE-HB', 'DE-HH', 'DE-NI', 'DE-SH'],
		near: []
	},
	{
		key: 'mainz',
		name: 'Giftnotruf Mainz',
		phone: '06131 19240',
		states: ['DE-RP', 'DE-HE', 'DE-SL'],
		near: []
	},
	{ key: 'muenchen', name: 'Giftnotruf München', phone: '089 19240', states: [], near: ['DE-BY'] }
] as const satisfies readonly {
	key: string;
	name: string;
	phone: string;
	states: readonly string[];
	near: readonly string[];
}[];

export type PoisonCentreKey = (typeof POISON_CENTRES)[number]['key'];

/** Gewählt, sonst nach Bundesland (zuständig oder naheliegend) */
export function poisonCentreFor(chosen: string | null, state: string | null) {
	return (
		POISON_CENTRES.find((c) => c.key === chosen) ??
		POISON_CENTRES.find((c) => state && (c.states as readonly string[]).includes(state)) ??
		POISON_CENTRES.find((c) => state && (c.near as readonly string[]).includes(state)) ??
		null
	);
}

/** Bundesweite Nummern, immer gleich */
export const EMERGENCY_NUMBERS = [
	{ label: 'Notruf (Rettungsdienst, Feuerwehr)', phone: '112' },
	{ label: 'Ärztlicher Bereitschaftsdienst', phone: '116117' },
	{ label: 'Polizei', phone: '110' }
];

export const CONTACT_KINDS = {
	parent: 'Eltern',
	doctor: 'Kinderarzt',
	family: 'Familie & Nachbarn',
	other: 'Sonstiges'
} as const;
export type ContactKind = keyof typeof CONTACT_KINDS;
export const MAX_CONTACTS = 12;

/** „0151 234“ → „+49151234“ für tel:-Links (nur Ziffern und führendes +) */
export function telHref(phone: string): string {
	const clean = phone.replace(/[^\d+]/g, '');
	return `tel:${clean}`;
}

/** Babysitter-Modus läuft? */
export function babysitterActive(until: Date | string | null, now = new Date()): boolean {
	return !!until && new Date(until).getTime() > now.getTime();
}

// ── Bei Bedarf: Mindestabstand und Höchstmenge ───────────────────────────────────────────────

export const MAX_PRN_HOURS = 48;
export const MAX_PRN_PER_DAY = 12;
const HOUR = 3_600_000;

export type PrnLimits = { minHours: number | null; maxPerDay: number | null };
export type PrnStatus = {
	/** Gaben in den letzten 24 Stunden */
	count: number;
	/** Frühestens wieder ab (null: jetzt möglich) */
	next: Date | null;
	/** Was gerade dagegen spricht */
	reason: 'interval' | 'max' | null;
};

/**
 * Darf jetzt wieder gegeben werden? Mindestabstand ab der letzten Gabe, Höchstmenge über
 * 24 Stunden gleitend (so steht es auf Beipackzetteln: „höchstens 3-mal in 24 Stunden“).
 */
export function prnStatus(
	limits: PrnLimits,
	given: (Date | string)[],
	now = new Date()
): PrnStatus {
	const times = given
		.map((g) => new Date(g).getTime())
		.filter((t) => t <= now.getTime() && t > now.getTime() - Math.max(24, MAX_PRN_HOURS) * HOUR)
		.sort((a, b) => a - b);
	const day = times.filter((t) => t > now.getTime() - 24 * HOUR);
	let next = 0;
	let reason: PrnStatus['reason'] = null;
	if (limits.maxPerDay && day.length >= limits.maxPerDay) {
		next = day[day.length - limits.maxPerDay] + 24 * HOUR;
		reason = 'max';
	}
	const last = times.at(-1);
	if (
		limits.minHours &&
		last !== undefined &&
		last + limits.minHours * HOUR > Math.max(next, now.getTime())
	) {
		next = last + limits.minHours * HOUR;
		reason = 'interval';
	}
	return {
		count: day.length,
		next: next > now.getTime() ? new Date(next) : null,
		reason: next > now.getTime() ? reason : null
	};
}

/** Warnung in einem Satz – oder null */
export function prnWarning(
	name: string,
	limits: PrnLimits,
	status: PrnStatus,
	clock: (d: Date) => string
): string | null {
	if (!status.next) return null;
	const at = clock(status.next);
	if (status.reason === 'max') {
		return `${name}: schon ${status.count}-mal in 24 Stunden (höchstens ${limits.maxPerDay}) – erst wieder ab ${at} Uhr.`;
	}
	return `${name}: Mindestabstand ${limits.minHours} Std. – erst wieder ab ${at} Uhr.`;
}

// ── Fieber und Beschwerden ───────────────────────────────────────────────────────────────────

/** „38,5“, „38.5“, „38“ → Zehntelgrad (385); Unsinn → null */
export function parseTemperature(text: string): number | null {
	const m = /^\s*(\d{2})(?:[.,](\d))?\s*(?:°\s*C?)?\s*$/.exec(text);
	if (!m) return null;
	const tenths = Number(m[1]) * 10 + Number(m[2] ?? 0);
	return tenths >= 340 && tenths <= 430 ? tenths : null;
}

export function formatTemperature(tenths: number): string {
	return `${Math.floor(tenths / 10)},${tenths % 10} °C`;
}

/** Einordnung (Kinder, im Ohr/Po gemessen): ab 38,5 Fieber, ab 37,6 erhöht */
export function feverLevel(tenths: number): 'high' | 'fever' | 'raised' | 'normal' | 'low' {
	if (tenths >= 395) return 'high';
	if (tenths >= 385) return 'fever';
	if (tenths >= 376) return 'raised';
	if (tenths < 355) return 'low';
	return 'normal';
}

/** Diskret (P20): Name, Menge und Hinweis bleiben am Tablet verborgen */
export const DISCREET_NAME = '🩺';

type Maskable = { memberId: string; name: string; dose: string | null };

/**
 * Am Tablet sieht nur die Person selbst oder ein angemeldeter Elternteil, was es ist –
 * alle anderen nur 🩺 und die Uhrzeit.
 */
export function maskDiscreet<
	M extends Maskable & { id: string; discreet?: boolean; note?: string | null },
	S extends Maskable & { medicationId: string }
>(
	d: { medications: M[]; slots: S[] },
	viewer: { id: string; role: string } | null
): { medications: M[]; slots: S[] } {
	const hidden = new Set(
		d.medications
			.filter((m) => m.discreet && viewer?.role !== 'parent' && viewer?.id !== m.memberId)
			.map((m) => m.id)
	);
	if (!hidden.size) return d;
	return {
		medications: d.medications.map((m) =>
			hidden.has(m.id) ? { ...m, name: DISCREET_NAME, dose: null, note: null } : m
		),
		slots: d.slots.map((s) =>
			hidden.has(s.medicationId) ? { ...s, name: DISCREET_NAME, dose: null } : s
		)
	};
}
