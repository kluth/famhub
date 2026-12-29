/**
 * Gesprochene Antworten auf Abfragen am Tablet (P2): Stundenplan, Abfahrten, Bringen und
 * Abholen, Fristen, „Wann zuletzt Medizin?“, „Was hab ich verpasst?“. Reine Logik.
 */
import { addDays } from '#lib/chores/schedule.js';
import { dateWords, listJoin, timeWords } from './say.js';

// ── Bringen und Abholen ─────────────────────────────────────────────────────

export type EscortLine = {
	child: string;
	kind: 'bring' | 'pick';
	who: string | null;
	time: string;
	status: string;
};

/** „Heute holt Mama Lina um 15 Uhr ab. Ben abholen um 16 Uhr: noch offen.“ */
export function escortAnswer(
	lines: EscortLine[],
	when: string,
	kind: 'bring' | 'pick' | null,
	child: string | null
): string {
	const hit = lines.filter((l) => (!kind || l.kind === kind) && (!child || l.child === child));
	const what = kind === 'bring' ? 'Bringen' : kind === 'pick' ? 'Abholen' : 'Bringen und Abholen';
	if (!hit.length) {
		return `${cap(when)} ist ${child ? `für ${child} ` : ''}fürs ${what} nichts eingetragen.`;
	}
	return hit
		.map((l) => {
			const verb = l.kind === 'bring' ? 'bringt' : 'holt';
			const tail = l.kind === 'pick' ? ' ab' : '';
			if (l.status === 'off') {
				return `${l.child} muss ${when} nicht ${l.kind === 'bring' ? 'gebracht' : 'abgeholt'} werden.`;
			}
			if (!l.who || l.status === 'open') {
				return `${l.child} ${l.kind === 'bring' ? 'bringen' : 'abholen'} um ${timeWords(l.time)}: noch offen – wer kann?`;
			}
			return `${cap(when)} ${verb} ${l.who} ${l.child} um ${timeWords(l.time)}${tail}.`;
		})
		.join(' ');
}

// ── Stundenplan ─────────────────────────────────────────────────────────────

export type LessonLine = {
	start: string;
	end: string;
	subject: string;
	subjectLong?: string | null;
	status: string;
};

/** „Lina hat heute 5 Stunden: Mathe, Deutsch … Schluss ist um 12 Uhr 15. Sport fällt aus.“ */
export function scheduleAnswer(name: string, when: string, lessons: LessonLine[]): string {
	const held = lessons.filter((l) => l.status !== 'cancelled');
	const off = lessons.filter((l) => l.status === 'cancelled');
	if (!held.length) {
		return off.length
			? `${name} hat ${when} keinen Unterricht – alles fällt aus.`
			: `Für ${name} ist ${when} kein Unterricht eingetragen.`;
	}
	const subjects = [...new Set(held.map((l) => l.subjectLong || l.subject))];
	const end = held.reduce((a, l) => (l.end > a ? l.end : a), held[0].end);
	const n = held.length;
	let say = `${name} hat ${when} ${n === 1 ? 'eine Stunde' : `${n} Stunden`}: ${listJoin(subjects)}. Schluss ist um ${timeWords(end)}.`;
	if (off.length) {
		const names = [...new Set(off.map((l) => l.subjectLong || l.subject))];
		say += ` ${listJoin(names)} ${names.length === 1 ? 'fällt' : 'fallen'} aus.`;
	}
	return say;
}

// ── Abfahrten ───────────────────────────────────────────────────────────────

export type BoardLine = {
	name: string;
	walkMinutes: number;
	departures: { line: string; headsign: string; expected: string; cancelled: boolean }[] | null;
};

const minutesFrom = (iso: string, now: Date) =>
	Math.round((new Date(iso).getTime() - now.getTime()) / 60_000);

/** „Ab Lindenplatz: Bus 42 nach Bahnhof in 4 Minuten, danach in 14 Minuten.“ */
export function departuresAnswer(boards: BoardLine[], now: Date): string {
	if (!boards.length)
		return 'Es ist noch keine Haltestelle eingetragen. Das geht in der App unter Unterwegs.';
	const parts: string[] = [];
	for (const b of boards.slice(0, 2)) {
		if (b.departures === null) {
			parts.push(`Für ${b.name} komme ich gerade nicht an den Fahrplan.`);
			continue;
		}
		const next = b.departures
			.filter((d) => minutesFrom(d.expected, now) >= Math.max(0, b.walkMinutes - 1))
			.slice(0, 3);
		if (!next.length) {
			parts.push(`Ab ${b.name} fährt gerade nichts.`);
			continue;
		}
		const [first, ...rest] = next;
		const inMin = (d: (typeof next)[number]) => {
			const m = minutesFrom(d.expected, now);
			return m <= 0 ? 'jetzt' : m === 1 ? 'in einer Minute' : `in ${m} Minuten`;
		};
		let say = `Ab ${b.name}: ${first.line} nach ${first.headsign} ${first.cancelled ? 'fällt aus' : inMin(first)}`;
		const more = rest.filter((d) => !d.cancelled);
		if (more.length) say += `, danach ${listJoin(more.map((d) => `${d.line} ${inMin(d)}`))}`;
		say += '.';
		if (b.walkMinutes > 0) say += ` Zu Fuß sind es ${b.walkMinutes} Minuten.`;
		parts.push(say);
	}
	return parts.join(' ');
}

// ── Fristen ─────────────────────────────────────────────────────────────────

/** „Offen: Anmeldung Schwimmkurs bis morgen und Elternbrief bis 3. Januar.“ */
export function deadlinesAnswer(
	list: { title: string; due: string; who: string | null }[],
	today: string
): string {
	if (!list.length) return 'Gerade sind keine Fristen offen.';
	const when = (due: string) =>
		due < today
			? `seit ${dateWords(due)} überfällig`
			: due === today
				? 'bis heute'
				: due === addDays(today, 1)
					? 'bis morgen'
					: `bis ${dateWords(due)}`;
	const shown = list
		.slice(0, 3)
		.map((d) => `${d.title}${d.who ? ` (${d.who})` : ''} ${when(d.due)}`);
	const more = list.length > 3 ? ` Dazu ${list.length - 3} weitere in der App.` : '';
	return `${list.length === 1 ? 'Eine Frist ist offen' : `${list.length} Fristen sind offen`}: ${listJoin(shown)}.${more}`;
}

// ── Medizin: wann zuletzt? ──────────────────────────────────────────────────

export type MedLine = { person: string; name: string; lastGiven: Date | null };

function agoWords(minutes: number): string {
	if (minutes < 60) return minutes <= 1 ? 'gerade eben' : `vor ${minutes} Minuten`;
	const h = Math.floor(minutes / 60);
	return h === 1 ? 'vor einer Stunde' : `vor ${h} Stunden`;
}

/**
 * „Lina hat Ibuprofen zuletzt heute um 14 Uhr 10 bekommen – vor 3 Stunden.“ Gefiltert nach
 * Medikament und Person, wenn genannt.
 */
export function lastDoseAnswer(
	meds: MedLine[],
	query: { med: string | null; person: string | null },
	now: Date,
	clock: (at: Date) => { day: string; time: string },
	today: string
): string {
	const hit = meds.filter(
		(m) =>
			(!query.med || m.name.toLowerCase() === query.med.toLowerCase()) &&
			(!query.person || m.person === query.person)
	);
	if (!hit.length) return 'Dazu ist kein Medikament eingetragen.';
	return hit
		.slice(0, 3)
		.map((m) => {
			if (!m.lastGiven) return `${m.person} hat ${m.name} noch nicht bekommen.`;
			const { day, time } = clock(m.lastGiven);
			const dayWord =
				day === today ? 'heute' : day === addDays(today, -1) ? 'gestern' : `am ${dateWords(day)}`;
			const ago = Math.round((now.getTime() - m.lastGiven.getTime()) / 60_000);
			return `${m.person} hat ${m.name} zuletzt ${dayWord} um ${timeWords(time)} bekommen${ago < 24 * 60 ? ` – ${agoWords(ago)}` : ''}.`;
		})
		.join(' ');
}

// ── Was hab ich verpasst? ───────────────────────────────────────────────────

/** Zusammenfassung aus einzelnen Punkten; nichts Neues: freundlich sagen */
export function missedAnswer(name: string | null, items: string[]): string {
	if (!items.length) return `${name ? `${name}, du` : 'Du'} hast nichts verpasst – alles ruhig.`;
	return `${name ? `${name}, seit` : 'Seit'} du zuletzt da warst: ${listJoin(items.slice(0, 5))}.`;
}

function cap(s: string) {
	return s.charAt(0).toUpperCase() + s.slice(1);
}

// ── Wochenbriefing ──────────────────────────────────────────────────────────

export type WeekDay = {
	day: string;
	events: { title: string; time: string | null }[];
	/** Schon fertig formuliert: „Paul hat Geburtstag“, „Biotonne“, „Frist: Anmeldung“ */
	notes: string[];
};
export type WeekBand = { day: string; label: string; items: string[] }[];

const WEEKDAY_NAMES = [
	'Montag',
	'Dienstag',
	'Mittwoch',
	'Donnerstag',
	'Freitag',
	'Samstag',
	'Sonntag'
];

function weekdayOf(day: string) {
	const [y, m, d] = day.split('-').map(Number);
	return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** Gesprochen etwa 30 Sekunden (höchstens zehn Dinge), dazu ein Band mit allen Tagen */
export function weekBrief(days: WeekDay[], today: string): { say: string; band: WeekBand } {
	const band: WeekBand = days.map((d) => {
		const [, m, dd] = d.day.split('-').map(Number);
		return {
			day: d.day,
			label: `${WEEKDAY_NAMES[weekdayOf(d.day)].slice(0, 2)} ${dd}.${m}.`,
			items: [...d.events.map((e) => (e.time ? `${e.time} ${e.title}` : e.title)), ...d.notes]
		};
	});
	const busy = days.filter((d) => d.events.length || d.notes.length);
	if (!busy.length) return { say: 'Die Woche ist noch ganz frei.', band };
	let budget = 10;
	let left = 0;
	const parts: string[] = [];
	for (const d of busy) {
		const things = [
			...d.events.map((e) => (e.time ? `${e.title} um ${timeWords(e.time)}` : e.title)),
			...d.notes
		];
		const take = things.slice(0, Math.max(0, Math.min(3, budget)));
		left += things.length - take.length;
		budget -= take.length;
		if (!take.length) continue;
		const name =
			d.day === today
				? 'Heute'
				: d.day === addDays(today, 1)
					? 'Morgen'
					: WEEKDAY_NAMES[weekdayOf(d.day)];
		parts.push(`${name}: ${listJoin(take)}.`);
	}
	const more = left
		? ` Dazu ${left === 1 ? 'noch eine Sache' : `noch ${left} Dinge`} – steht alles auf dem Band.`
		: '';
	return { say: `Deine Woche. ${parts.join(' ')}${more}`, band };
}
