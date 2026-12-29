/**
 * Stundenvorhersage (AM-05) und Kurzfrist-Unwetter (JJ-17): Antworten wie „Regnet es um 17 Uhr?“,
 * „Wann hört der Regen auf?“, ein Mähfenster und eine Warnung, wenn in den nächsten Stunden
 * Gewitter, Sturm oder Starkregen kommen – mit Countdown und Checkliste.
 */
export type Hour = {
	/** Ortszeit „YYYY-MM-DDTHH:00“ */
	time: string;
	temp: number;
	/** Regenwahrscheinlichkeit in % (oder null) */
	rainProb: number | null;
	/** Niederschlag in mm in dieser Stunde */
	rain: number;
	code: number;
	/** Böen in km/h */
	gusts: number | null;
};

/** Ab hier gilt eine Stunde als nass */
export const WET_PROB = 50;
export const WET_MM = 0.2;
export const STORM_GUSTS = 70;
export const HEAVY_RAIN_MM = 8;
export const STORM_AHEAD_HOURS = 6;

export const isWet = (h: Hour) => h.rain >= WET_MM || (h.rainProb ?? 0) >= WET_PROB;
const hourOf = (time: string) => Number(time.slice(11, 13));
const dayOf = (time: string) => time.slice(0, 10);

/** Die Stunden ab der laufenden Stunde (nowLocal = „YYYY-MM-DDTHH:MM“) */
export function upcoming(hours: readonly Hour[], nowLocal: string): Hour[] {
	const cur = `${nowLocal.slice(0, 13)}:00`;
	return hours.filter((h) => h.time >= cur);
}

export type RainAt = { hour: Hour; wet: boolean };

/** Wetter zur vollen Stunde an einem Tag */
export function hourAt(hours: readonly Hour[], day: string, hour: number): Hour | null {
	return hours.find((h) => dayOf(h.time) === day && hourOf(h.time) === hour) ?? null;
}

/** Tageszeiten für „heute Nachmittag“ */
export const PARTS = {
	morgens: [6, 10],
	vormittags: [9, 12],
	mittags: [11, 14],
	nachmittags: [13, 18],
	abends: [17, 22],
	nachts: [22, 24]
} as const;
export type DayPart = keyof typeof PARTS;

export function partSummary(hours: readonly Hour[], day: string, part: DayPart) {
	const [from, to] = PARTS[part];
	const list = hours.filter(
		(h) => dayOf(h.time) === day && hourOf(h.time) >= from && hourOf(h.time) < to
	);
	if (!list.length) return null;
	const wet = list.filter(isWet);
	return {
		temp: Math.round(list.reduce((n, h) => n + h.temp, 0) / list.length),
		maxProb: Math.max(...list.map((h) => h.rainProb ?? 0)),
		rain: Math.round(list.reduce((n, h) => n + h.rain, 0) * 10) / 10,
		firstWet: wet[0] ?? null
	};
}

/** Wann hört der Regen auf? null = es regnet gerade nicht; 'later' = nicht in Sicht */
export function rainStops(hours: readonly Hour[], nowLocal: string): Hour | 'later' | null {
	const next = upcoming(hours, nowLocal);
	if (!next.length || !isWet(next[0])) return null;
	for (let i = 1; i < next.length - 1; i++) {
		if (!isWet(next[i]) && !isWet(next[i + 1])) return next[i];
	}
	return 'later';
}

/** Wann kommt der nächste Regen? */
export function nextRain(hours: readonly Hour[], nowLocal: string): Hour | null {
	return upcoming(hours, nowLocal).find(isWet) ?? null;
}

/**
 * Mähfenster: `need` trockene Stunden am Stück zwischen `from` und `to` Uhr, und die Stunde
 * davor ebenfalls trocken (sonst ist das Gras nass).
 */
export function dryWindow(
	hours: readonly Hour[],
	nowLocal: string,
	need = 3,
	from = 9,
	to = 19
): { start: Hour; end: Hour } | null {
	const all = upcoming(hours, nowLocal);
	for (let i = 0; i + need <= all.length; i++) {
		const run = all.slice(i, i + need);
		const before = all[i - 1] ?? hours[hours.indexOf(all[0]) - 1];
		if (hourOf(run[0].time) < from) continue;
		if (hourOf(run[need - 1].time) >= to) continue;
		if (dayOf(run[0].time) !== dayOf(run[need - 1].time)) continue;
		if (run.some(isWet) || (before && isWet(before))) continue;
		return { start: run[0], end: run[need - 1] };
	}
	return null;
}

export type StormKind = 'gewitter' | 'sturm' | 'starkregen';
export type Storm = { hour: Hour; kind: StormKind; minutes: number };

export const STORM_LABEL: Record<StormKind, string> = {
	gewitter: 'Gewitter',
	sturm: 'Sturmböen',
	starkregen: 'Starkregen'
};

export const STORM_CHECKLIST: Record<StormKind, readonly string[]> = {
	gewitter: [
		'Gartenmöbel und Sonnenschirm rein',
		'Fenster und Dachfenster zu',
		'Trampolin sichern',
		'Kinder rein holen',
		'Wäsche von der Leine'
	],
	sturm: [
		'Gartenmöbel, Mülltonnen und Kübel sichern',
		'Trampolin festbinden',
		'Fenster und Markise zu',
		'Auto nicht unter Bäume stellen'
	],
	starkregen: ['Fenster und Dachfenster zu', 'Kellerfenster und Lichtschacht prüfen', 'Wäsche rein']
};

function stormKind(h: Hour): StormKind | null {
	if (h.code >= 95) return 'gewitter';
	if ((h.gusts ?? 0) >= STORM_GUSTS) return 'sturm';
	if (h.rain >= HEAVY_RAIN_MM) return 'starkregen';
	return null;
}

/** Kommt in den nächsten Stunden etwas Heftiges? Minuten ab jetzt bis zum Beginn der Stunde. */
export function stormSoon(
	hours: readonly Hour[],
	nowLocal: string,
	ahead = STORM_AHEAD_HOURS
): Storm | null {
	const nowMin = minutesOf(nowLocal);
	for (const h of upcoming(hours, nowLocal).slice(0, ahead + 1)) {
		const kind = stormKind(h);
		if (kind) return { hour: h, kind, minutes: Math.max(0, minutesOf(h.time) - nowMin) };
	}
	return null;
}

/** Minuten seit 1970 für eine Ortszeit (nur für Abstände – die Zone kürzt sich heraus) */
function minutesOf(local: string): number {
	return Math.round(Date.parse(`${local.slice(0, 16)}:00Z`) / 60_000);
}

export function inWords(minutes: number): string {
	if (minutes < 50) return 'gleich';
	const h = Math.round(minutes / 60);
	return h === 1 ? 'in etwa einer Stunde' : `in etwa ${h} Stunden`;
}

export function stormSay(storm: Storm): string {
	const list = STORM_CHECKLIST[storm.kind].slice(0, 3).join(', ');
	return `Achtung: ${STORM_LABEL[storm.kind]} ${inWords(storm.minutes)}, gegen ${hourOf(storm.hour.time)} Uhr. Jetzt noch: ${list}.`;
}
