/**
 * Müllabfuhr: Arten, Zuordnung aus Kalendertexten und feste Rhythmen.
 * Reine Logik, im Browser und auf dem Server nutzbar.
 */
import { addDays, dayNumber, isoWeekday } from '#lib/chores/schedule.js';

export type WasteType = 'rest' | 'bio' | 'paper' | 'plastic' | 'glass' | 'bulky' | 'other';

/**
 * `tone`: Rand und Fläche eines Chips, `dot`: der Farbpunkt. Die Klassen stehen ausgeschrieben
 * hier, damit Tailwind sie findet.
 */
export const WASTE_TYPES: Record<
	WasteType,
	{ label: string; icon: string; tone: string; dot: string }
> = {
	rest: {
		label: 'Restmüll',
		icon: '⚫',
		tone: 'border-bin-rest bg-bin-rest-soft',
		dot: 'bg-bin-rest'
	},
	bio: { label: 'Biotonne', icon: '🟤', tone: 'border-bin-bio bg-bin-bio-soft', dot: 'bg-bin-bio' },
	paper: {
		label: 'Papier',
		icon: '🔵',
		tone: 'border-bin-paper bg-bin-paper-soft',
		dot: 'bg-bin-paper'
	},
	plastic: {
		label: 'Gelber Sack',
		icon: '🟡',
		tone: 'border-bin-plastic bg-bin-plastic-soft',
		dot: 'bg-bin-plastic'
	},
	glass: {
		label: 'Glas',
		icon: '🟢',
		tone: 'border-bin-glass bg-bin-glass-soft',
		dot: 'bg-bin-glass'
	},
	bulky: {
		label: 'Sperrmüll',
		icon: '🛋️',
		tone: 'border-bin-bulky bg-bin-bulky-soft',
		dot: 'bg-bin-bulky'
	},
	other: {
		label: 'Abholung',
		icon: '🗑️',
		tone: 'border-bin-other bg-bin-other-soft',
		dot: 'bg-bin-other'
	}
};

export const WASTE_TYPE_KEYS = Object.keys(WASTE_TYPES) as WasteType[];

/** Reihenfolge zählt: „Gelbe Tonne“ ist keine Restmülltonne, „Bioabfall“ kein Restabfall. */
const RULES: [RegExp, WasteType][] = [
	[/gelb|wertstoff|verpackung|\blvp\b|plastik|kunststoff/, 'plastic'],
	[/papier|pappe|karton|\bppk\b|blaue/, 'paper'],
	[/\bbio|kompost|grün(?:gut|schnitt|abfall)|laub/, 'bio'],
	[/glas/, 'glass'],
	[/sperr/, 'bulky'],
	[/rest|haus(?:halts)?müll|graue|schwarze/, 'rest']
];

/** „Gelbe Tonne (14-tägig)“ → plastic, „Restabfall 80l“ → rest */
export function classifyWaste(summary: string): WasteType {
	const text = summary.toLocaleLowerCase('de-DE');
	return RULES.find(([re]) => re.test(text))?.[1] ?? 'other';
}

export type WasteRule = { type: WasteType; startDate: string; intervalWeeks: number };

export const WASTE_INTERVALS = [1, 2, 3, 4] as const;

/** Termine einer festen Regel („ab 6.1. alle 2 Wochen“) zwischen `from` und `to` (inklusive). */
export function ruleDates(
	rule: Pick<WasteRule, 'startDate' | 'intervalWeeks'>,
	from: string,
	to: string
) {
	// 0 Wochen: einmalig
	if (rule.intervalWeeks === 0) {
		return rule.startDate >= from && rule.startDate <= to ? [rule.startDate] : [];
	}
	const step = rule.intervalWeeks * 7;
	const start = dayNumber(rule.startDate);
	const first = Math.max(0, Math.ceil((dayNumber(from) - start) / step));
	const dates: string[] = [];
	for (let i = first; ; i++) {
		const date = addDays(rule.startDate, i * step);
		if (date > to) break;
		dates.push(date);
	}
	return dates;
}

export type Pickup = { date: string; type: WasteType; label: string };

/**
 * Feiertag in der Abfuhrwoche: Fällt von Montag bis zum Abholtag ein Feiertag, verschiebt sich die
 * Abholung um einen Tag (zwei Feiertage: zwei Tage) – so machen es die meisten Entsorger.
 * `isHoliday(day)`: gesetzlicher Feiertag.
 */
export function shiftForHolidays(date: string, isHoliday: (day: string) => boolean): string {
	const wd = isoWeekday(date);
	if (wd > 5) return date;
	let shift = 0;
	for (let i = wd - 1; i >= 0; i--) if (isHoliday(addDays(date, -i))) shift++;
	let out = addDays(date, shift);
	// Landet die Abholung selbst auf einem Feiertag, noch einen Tag weiter
	while (shift > 0 && isHoliday(out)) out = addDays(out, 1);
	return out;
}

/** Weihnachtsbaum-Abholung (aus dem Kalender oder eigenem Namen) */
export function isTreePickup(p: Pick<Pickup, 'label'>): boolean {
	return /weihnachtsb|tannenb|christb|\bbaum/i.test(p.label);
}

/** Fasst Abholungen zusammen: je Tag und Art nur einmal, nach Datum sortiert. */
export function mergePickups(list: Pickup[]): Pickup[] {
	const seen = new Map<string, Pickup>();
	for (const p of list) {
		const key = `${p.date}:${p.type}`;
		if (!seen.has(key)) seen.set(key, p);
	}
	return [...seen.values()].sort(
		(a, b) =>
			a.date.localeCompare(b.date) ||
			WASTE_TYPE_KEYS.indexOf(a.type) - WASTE_TYPE_KEYS.indexOf(b.type)
	);
}

/** Abholungen nach Tag gruppiert (Reihenfolge bleibt erhalten). */
export function pickupsByDay<T extends Pick<Pickup, 'date'>>(list: T[]): Map<string, T[]> {
	const map = new Map<string, T[]>();
	for (const p of list) map.set(p.date, [...(map.get(p.date) ?? []), p]);
	return map;
}

/** Anzeigename: bei „Sonstiges“ der Text aus dem Kalender, sonst die Art. */
export function pickupLabel(p: Pick<Pickup, 'type' | 'label'>) {
	return p.type === 'other' && p.label ? p.label : WASTE_TYPES[p.type].label;
}

/** Hinweis am Vorabend: „🟡 Morgen: Gelber Sack“ */
export function wasteNotice(list: Pickup[]) {
	return {
		title: `${list.map((p) => WASTE_TYPES[p.type].icon).join('')} Morgen: ${list.map(pickupLabel).join(', ')}`,
		body: 'Heute Abend rausstellen nicht vergessen.'
	};
}

/** Was steht für die Startseite an? Morgen hat Vorrang (rausstellen!), sonst heute. */
export function pickupHint(list: Pickup[], today: string) {
	const tomorrow = addDays(today, 1);
	const next = list.filter((p) => p.date === tomorrow);
	if (next.length) return { when: 'Morgen' as const, pickups: next };
	const now = list.filter((p) => p.date === today);
	if (now.length) return { when: 'Heute' as const, pickups: now };
	return null;
}

/** Wie viele Tage voraus die Startseiten Abholungen zeigen. */
export const WASTE_HORIZON_DAYS = 14;

export type PickupDay<T extends Pick<Pickup, 'date'> = Pickup> = { date: string; pickups: T[] };

/** Die nächsten `max` Abholtage ab heute (inklusive), nach Datum. */
export function upcomingPickupDays<T extends Pick<Pickup, 'date'>>(
	list: T[],
	today: string,
	max = 3
): PickupDay<T>[] {
	const sorted = list.filter((p) => p.date >= today).sort((a, b) => a.date.localeCompare(b.date));
	return [...pickupsByDay(sorted)].slice(0, max).map(([date, pickups]) => ({ date, pickups }));
}

const weekdayShort = new Intl.DateTimeFormat('de-DE', { weekday: 'short', timeZone: 'UTC' });
const dayMonth = new Intl.DateTimeFormat('de-DE', {
	day: 'numeric',
	month: 'numeric',
	timeZone: 'UTC'
});

/** „Heute“, „Morgen“, „Übermorgen“, sonst „Fr 25.12.“ */
export function pickupDayLabel(date: string, today: string) {
	const diff = dayNumber(date) - dayNumber(today);
	if (diff === 0) return 'Heute';
	if (diff === 1) return 'Morgen';
	if (diff === 2) return 'Übermorgen';
	const d = new Date(`${date}T00:00:00Z`);
	return `${weekdayShort.format(d).replace('.', '')} ${dayMonth.format(d)}`;
}
