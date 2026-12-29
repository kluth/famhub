/**
 * Familie & Kinder: Abstimmungen, Ausflugsideen, Wunschzettel, „Heute vor einem Jahr“,
 * Sprachnachrichten, Abendroutine und Aufsteh-Ampel. Reine Logik ohne Datenbank.
 */
import { addDays, dayNumber, isoWeekday } from './chores/schedule.js';
import type { MorningStep } from './morning.js';

// ── Abstimmungen ────────────────────────────────────────────────────────────

export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 8;
export const MAX_OPEN_POLLS = 10;

/** Antworten aus Zeilen (oder Kommas, wenn alles in einer Zeile steht), ohne Doppelte */
export function parseOptions(text: string): string[] {
	const parts = text.includes('\n') ? text.split('\n') : text.split(/[,;]/);
	const seen = new Set<string>();
	const out: string[] = [];
	for (const raw of parts) {
		const option = raw.trim().replace(/\s+/g, ' ').slice(0, 60);
		if (!option || seen.has(option.toLowerCase())) continue;
		seen.add(option.toLowerCase());
		out.push(option);
	}
	return out;
}

export type Tally = {
	counts: number[];
	total: number;
	/** Indizes mit den meisten Stimmen (leer ohne Stimmen) */
	leaders: number[];
};

export function tally(options: string[], votes: { choice: number }[]): Tally {
	const counts = options.map(() => 0);
	for (const v of votes) if (v.choice >= 0 && v.choice < counts.length) counts[v.choice]++;
	const total = counts.reduce((a, b) => a + b, 0);
	const max = Math.max(0, ...counts);
	const leaders = max > 0 ? counts.flatMap((c, i) => (c === max ? [i] : [])) : [];
	return { counts, total, leaders };
}

/** „Pizza gewinnt (3 von 4 Stimmen)“ / „Unentschieden: Pizza und Nudeln“ */
export function resultText(options: string[], t: Tally): string {
	if (!t.leaders.length) return 'Keine Stimmen abgegeben.';
	const names = t.leaders.map((i) => options[i]);
	if (names.length > 1) {
		return `Unentschieden: ${names.slice(0, -1).join(', ')} und ${names.at(-1)}`;
	}
	return `${names[0]} gewinnt (${t.counts[t.leaders[0]]} von ${t.total} Stimmen)`;
}

export type PollLike = { closesAt: Date | string | null; closedAt: Date | string | null };

export function pollOpen(poll: PollLike, now = new Date()): boolean {
	if (poll.closedAt) return false;
	return !poll.closesAt || new Date(poll.closesAt).getTime() > now.getTime();
}

export type ShownVote = { memberId: string | null; choice: number; kid: boolean };

/**
 * Meinung der Kinder bleibt privat (P18): Wer abgestimmt hat, sehen alle; was ein Kind gewählt
 * hat, sieht nur das Kind selbst. Die anderen sehen Kinderstimmen nur getrennt gezählt.
 */
export function shieldKidVotes(
	votes: { memberId: string; choice: number }[],
	kidIds: readonly string[],
	viewerId: string | null
): { votes: ShownVote[]; voters: string[] } {
	return {
		voters: votes.map((v) => v.memberId),
		votes: votes.map((v) => {
			const kid = kidIds.includes(v.memberId);
			return {
				memberId: kid && v.memberId !== viewerId ? null : v.memberId,
				choice: v.choice,
				kid
			};
		})
	};
}

/** Haben alle Stimmberechtigten abgestimmt? */
export function everyoneVoted(voterIds: string[], votes: { memberId: string }[]): boolean {
	if (!voterIds.length) return false;
	const voted = new Set(votes.map((v) => v.memberId));
	return voterIds.every((id) => voted.has(id));
}

// ── Ausflüge ────────────────────────────────────────────────────────────────

export type OutingSetting = 'outdoor' | 'indoor' | 'any';
export const OUTING_SETTINGS: Record<OutingSetting, string> = {
	outdoor: 'Draußen',
	indoor: 'Drinnen',
	any: 'Egal bei welchem Wetter'
};
export const MAX_OUTINGS = 100;

export function isOutingSetting(v: string): v is OutingSetting {
	return v in OUTING_SETTINGS;
}

/** Das kommende Wochenende (am Samstag: heute und morgen, am Sonntag: nur heute) */
export function weekendOf(today: string): { from: string; to: string } {
	const wd = isoWeekday(today);
	if (wd === 7) return { from: today, to: today };
	const sat = addDays(today, 6 - wd);
	return { from: sat, to: addDays(sat, 1) };
}

export type OutingLike = {
	id: string;
	title: string;
	setting: string;
	startOn: string | null;
	endOn: string | null;
	fans: string[];
	doneOn: string | null;
};

/** Läuft die Veranstaltung an einem der Tage? Ideen ohne Zeitraum gehen immer. */
export function availableIn(o: Pick<OutingLike, 'startOn' | 'endOn'>, from: string, to: string) {
	return (!o.startOn || o.startOn <= to) && (!o.endOn || o.endOn >= from);
}

/** Endet die Veranstaltung schon? (nur mit Zeitraum) */
export function isOver(o: Pick<OutingLike, 'endOn'>, today: string) {
	return !!o.endOn && o.endOn < today;
}

/**
 * Tipp fürs Wochenende: zuerst Veranstaltungen, die nur jetzt laufen (bald vorbei zuerst),
 * dann Ideen, die viele mitmachen wollen. Bei Regen nichts für draußen, bei schönem Wetter
 * zuerst draußen. Was in den letzten 8 Wochen gemacht wurde, kommt zuletzt.
 */
export function weekendPick<T extends OutingLike>(
	outings: T[],
	today: string,
	weather: { rainy: boolean } | null
): T | null {
	const { from, to } = weekendOf(today);
	const recent = (o: T) => !!o.doneOn && dayNumber(today) - dayNumber(o.doneOn) < 56;
	const candidates = outings.filter(
		(o) => availableIn(o, from, to) && !(weather?.rainy && o.setting === 'outdoor')
	);
	const score = (o: T) =>
		(recent(o) ? -1000 : 0) +
		(o.startOn || o.endOn
			? 100 - Math.min(90, o.endOn ? dayNumber(o.endOn) - dayNumber(to) : 90)
			: 0) +
		o.fans.length * 10 +
		(weather && !weather.rainy && o.setting === 'outdoor' ? 5 : 0) +
		(weather?.rainy && o.setting === 'indoor' ? 5 : 0);
	return (
		[...candidates].sort(
			(a, b) => score(b) - score(a) || a.title.localeCompare(b.title, 'de')
		)[0] ?? null
	);
}

/** Regnet es (Wettercode oder Wahrscheinlichkeit)? */
export function rainyDay(day: { code: number; precipitationProbability?: number | null }) {
	return (
		(day.precipitationProbability ?? 0) >= 50 ||
		[51, 53, 55, 61, 63, 65, 66, 67, 71, 73, 75, 80, 81, 82, 85, 86, 95, 96, 99].includes(day.code)
	);
}

// ── Wunschzettel ────────────────────────────────────────────────────────────

export const MAX_WISHES = 50;
export const MAX_GIFT_IDEAS = 50;

export type WishLike = {
	memberId: string;
	reservedBy: string | null;
	/** Reserviert über den Wunschzettel-Link (Verwandte ohne Konto) */
	reservedName?: string | null;
};

export type Viewer = { id: string; role: 'parent' | 'child' | 'guest' } | null;

/**
 * Was eine Person von einem Wunsch sehen darf: auf dem eigenen Zettel nie, ob jemand etwas
 * besorgt; ohne bekannte Person (Tablet ohne Anmeldung) auch nicht. Kinder sehen bei den
 * Geschwistern nur, was sie selbst besorgen – nicht, dass Mama schon etwas gekauft hat.
 */
export function wishForViewer<T extends WishLike>(wish: T, viewer: Viewer) {
	const mine = !!viewer && wish.reservedBy === viewer.id;
	const hide = !viewer || viewer.id === wish.memberId || (viewer.role === 'child' && !mine);
	return {
		...wish,
		reservedBy: hide ? null : wish.reservedBy,
		reservedName: hide ? null : (wish.reservedName ?? null),
		reserved: hide ? false : wish.reservedBy !== null || !!wish.reservedName,
		mine
	};
}

/**
 * Geschenkideen sieht jeder Erwachsene außer der Person, für die sie sind – am Tablet nur
 * angemeldet. Kinder sehen nur ihre eigenen Ideen (für die Geschwister oder die Eltern).
 */
export function giftIdeasFor<T extends { forMemberId: string; byMemberId?: string | null }>(
	ideas: T[],
	viewer: Viewer
) {
	if (!viewer) return [];
	return ideas.filter(
		(i) => i.forMemberId !== viewer.id && (viewer.role === 'parent' || i.byMemberId === viewer.id)
	);
}

// ── Heute vor einem Jahr ────────────────────────────────────────────────────

/**
 * Wie viele Jahre liegt `day` am selben Kalendertag vor `today`? (0 / null: nicht derselbe
 * Tag oder dasselbe Jahr). Wer am 29. Februar war, erscheint in anderen Jahren am 28.
 */
export function yearsAgo(day: string, today: string): number | null {
	const years = Number(today.slice(0, 4)) - Number(day.slice(0, 4));
	if (years <= 0) return null;
	const md = day.slice(5, 10);
	const todayMd = today.slice(5, 10);
	if (md === todayMd) return years;
	const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
	if (md === '02-29' && todayMd === '02-28' && !leap(Number(today.slice(0, 4)))) return years;
	return null;
}

export function yearsAgoText(years: number): string {
	return years === 1 ? 'Heute vor einem Jahr' : `Heute vor ${years} Jahren`;
}

/** Dieselben Kalendertage in den letzten `back` Jahren (für die Datenbankabfrage) */
export function sameDaysBefore(today: string, back = 10): string[] {
	const [y, md] = [Number(today.slice(0, 4)), today.slice(5, 10)];
	const days: string[] = [];
	for (let i = 1; i <= back; i++) {
		days.push(`${y - i}-${md}`);
		if (md === '02-28') days.push(`${y - i}-02-29`);
	}
	return days.filter((d) => yearsAgo(d, today) !== null);
}

// ── Sprachnachrichten ───────────────────────────────────────────────────────

export const VOICE_MAX_SECONDS = 120;
export const VOICE_MAX_BYTES = 3 * 1024 * 1024;
export const VOICE_KEEP_DAYS = 7;

/** Audioformat an den ersten Bytes erkennen (WebM/Opus aus Chrome, MP4 aus Safari, Ogg) */
export function sniffAudio(bytes: Uint8Array): 'audio/webm' | 'audio/mp4' | 'audio/ogg' | null {
	if (bytes.length < 12) return null;
	if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
		return 'audio/webm';
	}
	if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
		return 'audio/ogg';
	}
	if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
		return 'audio/mp4';
	}
	return null;
}

/** „0:07“, „1:42“ */
export function durationText(ms: number): string {
	const s = Math.max(1, Math.round(ms / 1000));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ── Abendroutine und Aufsteh-Ampel ──────────────────────────────────────────

export const DEFAULT_EVENING_STEPS: Omit<MorningStep, 'id'>[] = [
	{ icon: '🧸', label: 'Aufräumen' },
	{ icon: '🛁', label: 'Waschen' },
	{ icon: '👕', label: 'Schlafanzug an' },
	{ icon: '🪥', label: 'Zähne putzen' },
	{ icon: '🚽', label: 'Aufs Klo' },
	{ icon: '📖', label: 'Vorlesen' }
];

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const toHm = (min: number) => {
	const m = ((min % 1440) + 1440) % 1440;
	return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** Abendroutine von „Schlafenszeit − Vorlauf“ bis 30 Minuten nach der Schlafenszeit */
export function eveningWindow(bedtime: string, leadMinutes: number) {
	return { from: toHm(toMin(bedtime) - leadMinutes), bedtime, until: toHm(toMin(bedtime) + 30) };
}

/** Liegt `now` (HH:MM) im Abendfenster? Fenster über Mitternacht werden nicht unterstützt. */
export function inEvening(win: { from: string; until: string }, now: string) {
	return win.from <= win.until && now >= win.from && now < win.until;
}

/** Minuten bis zur Schlafenszeit (negativ: schon drüber) */
export function minutesUntil(time: string, now: string) {
	return toMin(time) - toMin(now);
}

export type Ampel = 'red' | 'yellow' | 'green';
/** So lange bleibt die Ampel nach der Aufstehzeit grün */
export const GREEN_MINUTES = 60;

/**
 * Aufsteh-Ampel: vor der Aufstehzeit rot („Liegen bleiben“), kurz davor gelb („Gleich“),
 * danach eine Stunde grün („Aufstehen!“). Ab mittags gilt die Zeit von morgen früh.
 * wakeTimes: Mo–So, leer = keine Ampel. Ergebnis null: keine Ampel zu zeigen.
 */
export function ampelState(
	wakeTimes: string[],
	yellowMinutes: number,
	today: string,
	now: string
): { state: Ampel; wake: string } | null {
	const afternoon = now >= '12:00';
	const day = afternoon ? addDays(today, 1) : today;
	const wake = wakeTimes[isoWeekday(day) - 1];
	if (!wake || !/^\d{2}:\d{2}$/.test(wake)) return null;
	if (afternoon) return { state: 'red', wake };
	const diff = toMin(wake) - toMin(now);
	if (diff > yellowMinutes) return { state: 'red', wake };
	if (diff > 0) return { state: 'yellow', wake };
	if (diff > -GREEN_MINUTES) return { state: 'green', wake };
	return null;
}

export const AMPEL_TEXT: Record<Ampel, string> = {
	red: 'Noch liegen bleiben',
	yellow: 'Gleich darfst du aufstehen',
	green: 'Guten Morgen – aufstehen!'
};

/** Abendansicht je Kind (vom Server, Schritte mit Erledigt-Stand) */
export type EveningChild = {
	memberId: string;
	bedtime: string;
	from: string;
	steps: { id: string; icon: string; label: string; done: boolean }[];
	minutesLeft: number;
	/** Im Abendfenster (sonst gerade vorbei, nur auf Wunsch gezeigt) */
	active: boolean;
	/** Heute früher gestartet (die Kinder waren schon müde) */
	early?: boolean;
	/** Für morgen: Losgehzeit und was in die Tasche muss (nur auf der Startseite gefüllt) */
	tomorrow?: { leaveAt: string | null; pack: { icon: string; item: string }[] };
};

/**
 * Darf diese Person die Sprachnachricht abspielen? Nachrichten an eine Person hört nur sie (und
 * wer sie geschickt hat); was am Tablet für die Eltern aufgenommen wurde, nur die Eltern und
 * wer es aufgenommen hat. „An alle“ hört jeder. `viewer` null: niemand angemeldet.
 */
export function voicePlayableBy(
	m: { fromMemberId: string | null; fromDevice: boolean; toMemberId: string | null },
	viewer: { id: string; role: 'parent' | 'child' | 'guest' } | null
) {
	if (m.fromDevice) {
		if (!viewer) return false;
		if (viewer.id === m.fromMemberId) return true;
		return m.toMemberId ? viewer.id === m.toMemberId : viewer.role === 'parent';
	}
	if (!m.toMemberId) return true;
	return !!viewer && (viewer.id === m.toMemberId || viewer.id === m.fromMemberId);
}
