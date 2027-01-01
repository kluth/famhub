/**
 * Morgen am Tablet: Wann muss ein Kind los, was nimmt es mit, und ist heute überhaupt Schule?
 * Reine Logik ohne Datenbank, damit sie sich gut testen lässt.
 */
import { isoWeekday } from '#lib/chores/schedule.js';
import { holidayName, schoolHolidayOn, type SchoolHoliday } from '#lib/holidays.js';
import { fold, tokenize } from '#lib/voice/text.js';
import type { MorningNoteView } from './morning-notes.js';

export type MorningStep = { id: string; icon: string; label: string };

export type PackItem = { key: string; icon: string; item: string; why: string };

export type PackRuleLike = {
	id: string;
	memberId: string | null;
	weekdays: number[];
	keyword: string | null;
	item: string;
	icon: string;
	/** Gültig ab/bis (YYYY-MM-DD, P15) – z. B. „ab dem neuen Schuljahr dienstags Schwimmen“ */
	validFrom?: string | null;
	validUntil?: string | null;
};

/** Gilt ein Plan-Eintrag an `date`? (ohne Grenzen: immer) */
export function validOn(
	entry: { validFrom?: string | null; validUntil?: string | null },
	date: string
): boolean {
	return (
		(!entry.validFrom || entry.validFrom <= date) && (!entry.validUntil || date <= entry.validUntil)
	);
}

/** Ein Termin des Kindes am Tag (Uhrzeit lokal, HH:MM; ganztägig ohne Uhrzeit) */
export type MorningEvent = { title: string; allDay: boolean; start: string | null };

export type WeatherDay = {
	code: number;
	tempMax: number;
	tempMin: number;
	precipitationProbability: number | null;
	/** Höchster UV-Index (Open-Meteo), wenn bekannt */
	uvIndex?: number | null;
};

/** Ab diesem UV-Index gehört Sonnenschutz auf die Mitbringliste */
export const UV_SUNSCREEN = 6;
export const MAX_STEPS = 10;
export const MAX_PACK_RULES = 60;
export const STEP_LABEL_MAX = 30;
export const PACK_ITEM_MAX = 40;
export const KEYWORD_MAX = 30;

/** Bilder für Schritte und Mitbring-Sachen */
export const MORNING_ICONS = [
	'⏰',
	'🚽',
	'🚿',
	'👕',
	'👖',
	'🧦',
	'🥣',
	'🍞',
	'🥛',
	'💊',
	'🪥',
	'💇',
	'🧴',
	'🎒',
	'🥪',
	'🍎',
	'💧',
	'👟',
	'🧥',
	'🧢',
	'🧤',
	'🧣',
	'☔',
	'🩱',
	'🥋',
	'⚽',
	'🎵',
	'🪈',
	'📚',
	'✏️',
	'📝',
	'🎨',
	'🩰',
	'🚲',
	'🛴',
	'🪪',
	'💶',
	'🔑',
	'😷',
	'🧸'
];

/** Vorschlag für Kinder, die noch keinen Fahrplan haben */
export const DEFAULT_STEPS: Omit<MorningStep, 'id'>[] = [
	{ icon: '🚽', label: 'Aufs Klo' },
	{ icon: '👕', label: 'Anziehen' },
	{ icon: '🥣', label: 'Frühstücken' },
	{ icon: '🪥', label: 'Zähne putzen' },
	{ icon: '💇', label: 'Haare kämmen' },
	{ icon: '🎒', label: 'Ranzen packen' },
	{ icon: '👟', label: 'Schuhe und Jacke' }
];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTime(value: string): boolean {
	return TIME.test(value);
}

export function minutesOf(time: string): number {
	return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

export function timeOf(minutes: number): string {
	const m = Math.max(0, Math.min(minutes, 24 * 60 - 1));
	return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Ganztägige Termine mit diesen Wörtern bedeuten: heute frei */
const FREE_WORDS = [
	'ferien',
	'urlaub',
	'frei',
	'schulfrei',
	'kitafrei',
	'brueckentag',
	'feiertag',
	'krank',
	'schliesstag',
	'schliesszeit'
];

function words(text: string): string[] {
	return tokenize(text).map((t) => t.norm);
}

function mentionsFree(title: string): boolean {
	const ws = words(title);
	return ws.some((w) => FREE_WORDS.includes(w) || w.endsWith('ferien') || w.endsWith('urlaub'));
}

/** Was außer den Terminen über freie Tage entscheidet */
export type FreeContext = {
	/** Bundesland für die landesweiten Feiertage (null: nur bundesweite) */
	state?: string | null;
	/** Schulferien – nur für Kinder, die in den Ferien frei haben */
	school?: SchoolHoliday[];
	/** Eingetragener Ausfall („🤒 krank“) */
	absent?: string | null;
	/** Stundenplan aus WebUntis für den Tag (null: kein Stundenplan) */
	lessons?: { start: string | null; regularStart: string } | null;
	/** So viel früher los bei Regen, Schnee oder Glätte (Minuten) */
	weatherBuffer?: number;
};

const RAIN_CODES = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99];

/** Regnet es (Wahrscheinlichkeit ab 50 % oder Regen im Wettercode)? */
export function isRainy(day: Pick<WeatherDay, 'code' | 'precipitationProbability'>): boolean {
	return (day.precipitationProbability ?? 0) >= 50 || RAIN_CODES.includes(day.code);
}

/** Regen, Schnee oder Glätte – dann lieber früher los */
export function badWeather(day: WeatherDay | null | undefined): boolean {
	if (!day) return false;
	const snow = [71, 73, 75, 77, 85, 86].includes(day.code);
	return snow || isRainy(day) || day.tempMin <= 0;
}

/**
 * Ist heute für das Kind frei? Gesetzliche Feiertage, Schulferien oder ein ganztägiger Termin
 * wie „Herbstferien“, „Kita geschlossen (Schließtag)“ oder „Lina krank“.
 */
export function freeReason(
	date: string,
	events: MorningEvent[],
	ctx: FreeContext = {}
): string | null {
	if (ctx.absent) return ctx.absent;
	const holiday = holidayName(date, ctx.state ?? null);
	if (holiday) return holiday;
	const ferien = schoolHolidayOn(date, ctx.school ?? []);
	if (ferien) return ferien.name;
	const free = events.find((e) => e.allDay && mentionsFree(e.title));
	return free ? free.title : null;
}

/** Losgehzeit fürs Ferienprogramm (P21c): Hinbringzeit minus Wegzeit und Wetterpuffer */
export function campLeave(bring: string, travel: number, buffer: number): string {
	return timeOf(Math.max(0, minutesOf(bring) - travel - buffer));
}

export type LeavePlan = {
	/** Losgehzeit (HH:MM) oder null = heute nicht */
	leaveAt: string | null;
	/** Woher die Zeit kommt: fester Plan, ein früherer Termin oder der Stundenplan */
	source: 'plan' | 'event' | 'school' | null;
	eventTitle: string | null;
	free: string | null;
	/** Wetterpuffer, der schon abgezogen ist (Minuten) */
	buffer?: number;
};

/** Termine ab so spät zählen nicht mehr zum Morgen */
const MORNING_UNTIL = 12 * 60;

/**
 * Losgehzeit: die feste Zeit für den Wochentag – es sei denn, ein Termin am Vormittag verlangt
 * früher loszugehen (Beginn minus Wegzeit).
 */
export function leavePlan(
	date: string,
	leaveTimes: string[],
	travelMinutes: number,
	events: MorningEvent[],
	ctx: FreeContext = {}
): LeavePlan {
	const free = freeReason(date, events, ctx);
	if (free) return { leaveAt: null, source: null, eventTitle: null, free };
	// Laut Stundenplan fällt alles aus
	if (ctx.lessons && ctx.lessons.start === null) {
		return { leaveAt: null, source: null, eventTitle: null, free: 'Alle Stunden fallen aus' };
	}
	const fixed = leaveTimes[isoWeekday(date) - 1] ?? '';
	let leaveAt = isTime(fixed) ? fixed : null;
	let source: LeavePlan['source'] = leaveAt ? 'plan' : null;
	let eventTitle: string | null = null;
	// Später Schulbeginn (erste Stunden fallen aus): um so viel später los
	const lessons = ctx.lessons;
	if (leaveAt && lessons?.start && lessons.start > lessons.regularStart) {
		leaveAt = timeOf(
			minutesOf(leaveAt) + minutesOf(lessons.start) - minutesOf(lessons.regularStart)
		);
		source = 'school';
		eventTitle = `Schulbeginn um ${lessons.start}`;
	}
	for (const e of events) {
		if (e.allDay || !e.start || !isTime(e.start)) continue;
		const start = minutesOf(e.start);
		if (start >= MORNING_UNTIL) continue;
		const go = timeOf(start - travelMinutes);
		if (!leaveAt || go < leaveAt) {
			leaveAt = go;
			source = 'event';
			eventTitle = e.title;
		}
	}
	const buffer = ctx.weatherBuffer ?? 0;
	if (leaveAt && buffer > 0) leaveAt = timeOf(Math.max(0, minutesOf(leaveAt) - buffer));
	const plan: LeavePlan = { leaveAt, source, eventTitle, free: null };
	return leaveAt && buffer > 0 ? { ...plan, buffer } : plan;
}

/** Wetter-Tipps für draußen. Schlüssel bleiben gleich, damit Abgehaktes erhalten bleibt. */
export function weatherItems(day: WeatherDay | null | undefined): PackItem[] {
	if (!day) return [];
	const items: PackItem[] = [];
	const snow = [71, 73, 75, 77, 85, 86].includes(day.code);
	const rainy =
		(day.precipitationProbability ?? 0) >= 50 ||
		[51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(day.code);
	if (rainy && !snow) {
		items.push({ key: 'weather:rain', icon: '🧥', item: 'Regenjacke', why: 'Es regnet heute' });
	}
	if (snow || day.tempMin <= 3) {
		items.push({
			key: 'weather:cold',
			icon: '🧤',
			item: 'Mütze und Handschuhe',
			why: snow ? 'Es schneit' : `Nur ${Math.round(day.tempMin)} Grad`
		});
	}
	// Sonnenschutz bei Hitze oder hohem UV-Index (ab 6, auch an kühleren Tagen)
	const uv = day.uvIndex ?? 0;
	if ((day.tempMax >= 25 && !rainy) || uv >= UV_SUNSCREEN) {
		items.push({
			key: 'weather:sun',
			icon: '🧢',
			item: 'Sonnencreme und Kappe',
			why: uv >= UV_SUNSCREEN ? `UV-Index ${uv}` : `Bis ${Math.round(day.tempMax)} Grad`
		});
	}
	return items;
}

/** Enthält der Titel das Stichwort (als Wort oder Wortanfang, „Schwimmkurs“ ← „Schwimm“)? */
export function matchesKeyword(title: string, keyword: string): boolean {
	const key = words(keyword);
	if (!key.length) return false;
	const ws = words(title);
	return key.every((k) => ws.some((w) => w.startsWith(k) || (k.length >= 6 && w.includes(k))));
}

/** Mitbringliste: feste Wochentage, Stichwörter in den heutigen Terminen, Wetter */
export function packList(
	date: string,
	memberId: string,
	rules: PackRuleLike[],
	events: MorningEvent[],
	weather: WeatherDay | null | undefined,
	dated: DatedPackItem[] = [],
	/** Fächer, die laut Stundenplan stattfinden („Sport fällt aus“ → kein Turnbeutel) */
	subjects: string[] = []
): PackItem[] {
	const weekday = isoWeekday(date);
	const items: PackItem[] = [];
	const seen = new Set<string>();
	const add = (item: PackItem) => {
		const id = fold(item.item);
		if (seen.has(id)) return;
		seen.add(id);
		items.push(item);
	};
	for (const d of dated) {
		if (d.day !== date || (d.memberId && d.memberId !== memberId)) continue;
		add({ key: `item:${d.id}`, icon: d.icon, item: d.item, why: 'Für heute notiert' });
	}
	for (const rule of rules) {
		if (rule.memberId && rule.memberId !== memberId) continue;
		if (!validOn(rule, date)) continue;
		if (rule.keyword) {
			if (rule.weekdays.length && !rule.weekdays.includes(weekday)) continue;
			const event = events.find((e) => matchesKeyword(e.title, rule.keyword!));
			const subject = event ? null : subjects.find((x) => matchesKeyword(x, rule.keyword!));
			if (event) add({ key: rule.id, icon: rule.icon, item: rule.item, why: event.title });
			else if (subject) add({ key: rule.id, icon: rule.icon, item: rule.item, why: subject });
		} else if (rule.weekdays.includes(weekday)) {
			add({ key: rule.id, icon: rule.icon, item: rule.item, why: 'Wie jeden ' + dayName(weekday) });
		}
	}
	for (const item of weatherItems(weather)) add(item);
	return items;
}

/**
 * Mitbringsel für einen einzelnen Termin (Erinnerung kurz vorher): Stichwort-Regeln, die auf den
 * Titel passen und für eine der Personen gelten (Regel ohne Person: für alle).
 */
export function eventPackItems(
	title: string,
	memberIds: string[],
	rules: PackRuleLike[],
	/** Tag des Termins: Regeln mit „gültig ab/bis“ nur in ihrem Zeitraum */
	date: string | null = null
): { icon: string; item: string }[] {
	const seen = new Set<string>();
	return rules.flatMap((r) => {
		if (!r.keyword || !matchesKeyword(title, r.keyword)) return [];
		if (date && !validOn(r, date)) return [];
		if (r.memberId && memberIds.length && !memberIds.includes(r.memberId)) return [];
		const id = fold(r.item);
		if (seen.has(id)) return [];
		seen.add(id);
		return [{ icon: r.icon, item: r.item }];
	});
}

const DAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export function dayName(isoDay: number): string {
	return DAY_NAMES[isoDay - 1] ?? '';
}

/**
 * Zeitfenster der Morgenansicht: `lead` Minuten vor dem ersten Losgehen bis 10 Minuten nach
 * dem letzten. null = heute keine Morgenansicht.
 */
export function morningWindow(
	leaveTimes: (string | null)[],
	leadMinutes: number
): { from: string; until: string } | null {
	const times = leaveTimes.filter((t): t is string => !!t).sort();
	if (!times.length) return null;
	return {
		from: timeOf(minutesOf(times[0]) - leadMinutes),
		until: timeOf(minutesOf(times[times.length - 1]) + 10)
	};
}

/**
 * Losgehzeit, wenn die Morgenroutine von Hand gestartet wird (Wochenende, Nachmittag, Ausflug):
 * die gewünschte Zeit, wenn sie noch kommt, sonst jetzt plus Vorlauf (mindestens 5 Minuten).
 */
export function manualLeave(now: string, leadMinutes: number, wanted?: string | null): string {
	if (wanted && isTime(wanted) && wanted > now) return wanted;
	return timeOf(minutesOf(now) + Math.max(5, leadMinutes));
}

/** Ist es gerade Morgen (lokale Uhrzeit HH:MM)? */
export function inWindow(window: { from: string; until: string } | null, now: string): boolean {
	return !!window && now >= window.from && now <= window.until;
}

/** Sichtbare Zeit: Anteil der vollen Scheibe (60 Minuten) und Farbe */
export function timeDisc(remainingMs: number): {
	fraction: number;
	minutes: number;
	tone: 'ok' | 'soon' | 'now';
} {
	const minutes = Math.ceil(Math.max(0, remainingMs) / 60_000);
	const fraction = Math.min(1, Math.max(0, remainingMs) / 3_600_000);
	const tone = minutes <= 5 ? 'now' : minutes <= 15 ? 'soon' : 'ok';
	return { fraction, minutes, tone };
}

/** „noch 12 Minuten“, „noch 1 Stunde 5 Minuten“, „Los geht’s!“ */
export function remainingLabel(minutes: number): string {
	if (minutes <= 0) return 'Los geht’s!';
	if (minutes < 60) return `noch ${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'}`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return `noch ${h} ${h === 1 ? 'Stunde' : 'Stunden'}${m ? ` ${m} Min.` : ''}`;
}

/** Uhrzeit zum Vorlesen: „7 Uhr 35“, „8 Uhr“ */
export function spokenTime(time: string): string {
	const h = Number(time.slice(0, 2));
	const m = Number(time.slice(3, 5));
	return m ? `${h} Uhr ${m}` : `${h} Uhr`;
}

/** Aufzählung: „A, B und C“ */
export function joinList(items: string[]): string {
	if (items.length <= 1) return items.join('');
	return `${items.slice(0, -1).join(', ')} und ${items[items.length - 1]}`;
}

export type MorningChild = {
	name: string;
	leaveAt: string | null;
	eventTitle: string | null;
	pack: PackItem[];
	free: string | null;
	/** Wetterpuffer in Minuten */
	buffer?: number;
};

/** Morgen-Ansage, kurz genug zum Zuhören */
export function announcement(
	date: string,
	children: MorningChild[],
	weather: { temperature: number; label: string } | null
): string {
	const parts = [`Guten Morgen! Heute ist ${dayName(isoWeekday(date))}.`];
	if (weather)
		parts.push(`Draußen sind es ${Math.round(weather.temperature)} Grad – ${weather.label}.`);
	for (const child of children) {
		if (child.free) {
			parts.push(`${child.name}, du hast heute frei.`);
			continue;
		}
		if (!child.leaveAt) continue;
		let line = `${child.name}, los geht es um ${spokenTime(child.leaveAt)}`;
		line += child.eventTitle ? `, wegen ${child.eventTitle}` : '';
		line += child.buffer ? ` – wegen des Wetters ${child.buffer} Minuten früher.` : '.';
		const things = child.pack.map((p) => p.item);
		if (things.length) line += ` Denk an ${joinList(things)}.`;
		parts.push(line);
	}
	return parts.join(' ');
}

/* Für das Tablet aufbereitet */
/** Mitbringsel für einen bestimmten Tag (z. B. aus einem Elternbrief) */
export type DatedPackItem = {
	id: string;
	memberId: string | null;
	day: string;
	item: string;
	icon: string;
};

export type MorningChildView = {
	memberId: string;
	leaveAt: string | null;
	/** Losgehzeit als Zeitpunkt (ISO), damit das Tablet die Minuten selbst zählen kann */
	leaveAtIso: string | null;
	/** Von Hand gestartet (sonst nach Plan, Stundenplan oder Termin) */
	manual?: boolean;
	/** Grund einer anderen Zeit: früher Termin oder „Erst um 09:45“ laut Stundenplan */
	eventTitle: string | null;
	free: string | null;
	/** Wegen Regen, Schnee oder Glätte so viele Minuten früher (0: nicht) */
	buffer: number;
	/** Verkehrsmittel heute (P21c) und ggf. „Heute lieber Bus …“ */
	mode?: { icon: string; label: string } | null;
	modeHint?: string | null;
	steps: (MorningStep & { done: boolean })[];
	pack: (PackItem & { done: boolean })[];
	/** Wer heute bringt (null: niemand eingetragen) */
	bring: {
		escortId: string | null;
		driver?: string | null;
		time: string;
		status: string;
	} | null;
};

export type MorningView = {
	day: string;
	window: { from: string; until: string } | null;
	active: boolean;
	children: MorningChildView[];
	/** Morgen-Erinnerungen des Tages („Nicht vergessen“) */
	notes?: MorningNoteView[];
};

export function newStepId(): string {
	return Math.random().toString(36).slice(2, 10);
}
