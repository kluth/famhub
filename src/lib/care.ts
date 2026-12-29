/**
 * Angehörige pflegen (P20c): Fahrdienst, Pflegekassen-Fristen, Pflegetagebuch und gefährdete
 * Kontakte, die in der Krank-Kaskade gewarnt werden. Reine Logik, ohne Datenbank.
 */
import { addDays } from './chores/schedule.js';

export const CARE_KINDS = {
	ride: { label: 'Fahrdienst', icon: '🚗' },
	deadline: { label: 'Frist', icon: '📌' },
	diary: { label: 'Pflegetagebuch', icon: '📓' }
} as const;
export type CareKind = keyof typeof CARE_KINDS;

export function isCareKind(v: unknown): v is CareKind {
	return typeof v === 'string' && Object.hasOwn(CARE_KINDS, v);
}

/**
 * Typische Fristen rund um die Pflegekasse – als Vorlage, das Datum tragt ihr selbst ein.
 * Bewusst ohne Beträge: die ändern sich jedes Jahr.
 */
export const CARE_DEADLINE_TEMPLATES = [
	'Beratungsbesuch nach § 37 Abs. 3 SGB XI (bei Pflegegeld)',
	'Entlastungsbetrag: Rest aus dem Vorjahr bis 30. Juni nutzen',
	'Verhinderungspflege beantragen',
	'Widerspruch Pflegegrad (ein Monat nach Bescheid)',
	'Pflegehilfsmittel nachbestellen',
	'Rezept für Dauermedikation holen'
] as const;

/** Pflegegrad 0 (keiner) bis 5 */
export const CARE_LEVELS = [0, 1, 2, 3, 4, 5] as const;

export type CareEntryLike = {
	id: string;
	kind: CareKind;
	on: string;
	time: string | null;
	title: string;
	driverId: string | null;
	minutes: number | null;
	done: boolean;
};

/** Anstehendes: Fahrten und Fristen ab heute, nach Datum; Erledigtes nicht */
export function upcoming<T extends CareEntryLike>(entries: T[], today: string, days = 60): T[] {
	const until = addDays(today, days);
	return entries
		.filter((e) => e.kind !== 'diary' && !e.done && e.on >= today && e.on <= until)
		.sort((a, b) => a.on.localeCompare(b.on) || (a.time ?? '').localeCompare(b.time ?? ''));
}

/** Überfällige Fristen (Fahrten in der Vergangenheit sind einfach vorbei) */
export function overdue<T extends CareEntryLike>(entries: T[], today: string): T[] {
	return entries.filter((e) => e.kind === 'deadline' && !e.done && e.on < today);
}

/**
 * Erinnerung, die heute fällig ist:
 * - Fahrt morgen ohne Fahrer → „Wer fährt?“ an die Eltern
 * - Fahrt morgen mit Fahrer → Erinnerung an den Fahrer
 * - Frist in 7 Tagen und am Tag selbst
 */
export type CareReminder =
	| { kind: 'ride-open'; entry: CareEntryLike }
	| { kind: 'ride'; entry: CareEntryLike }
	| { kind: 'deadline'; entry: CareEntryLike; days: 0 | 7 };

export function careReminders(entries: CareEntryLike[], today: string): CareReminder[] {
	const tomorrow = addDays(today, 1);
	const week = addDays(today, 7);
	const out: CareReminder[] = [];
	for (const e of entries) {
		if (e.done) continue;
		if (e.kind === 'ride' && e.on === tomorrow) {
			out.push(e.driverId ? { kind: 'ride', entry: e } : { kind: 'ride-open', entry: e });
		}
		if (e.kind === 'deadline' && (e.on === today || e.on === week)) {
			out.push({ kind: 'deadline', entry: e, days: e.on === today ? 0 : 7 });
		}
	}
	return out;
}

const de = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;

/** Pflegetagebuch als Text – für den Begutachtungstermin des Medizinischen Dienstes */
export function diaryText(
	name: string,
	entries: Pick<CareEntryLike, 'kind' | 'on' | 'time' | 'title' | 'minutes'>[]
): string {
	const diary = entries
		.filter((e) => e.kind === 'diary')
		.sort((a, b) => a.on.localeCompare(b.on) || (a.time ?? '').localeCompare(b.time ?? ''));
	const lines = [`Pflegetagebuch ${name}`, ''];
	if (!diary.length) lines.push('– noch keine Einträge');
	let day = '';
	let total = 0;
	for (const e of diary) {
		if (e.on !== day) {
			if (day) lines.push('');
			day = e.on;
			lines.push(de(e.on));
		}
		total += e.minutes ?? 0;
		lines.push(
			`– ${e.time ? `${e.time} ` : ''}${e.title}${e.minutes ? ` (${e.minutes} Min.)` : ''}`
		);
	}
	if (total) {
		const days = new Set(diary.map((e) => e.on)).size;
		lines.push('', `Zusammen ${total} Minuten an ${days} ${days === 1 ? 'Tag' : 'Tagen'}.`);
	}
	return lines.join('\n');
}

// ── Gefährdete Kontakte (Krank-Kaskade) ───────────────────────────────────

export type VulnerablePerson = { name: string; memberId: string | null };

type EventLike = {
	title: string;
	allDay: boolean;
	startDate: string | null;
	startAt: Date;
	memberIds: string[];
};

const fold = (s: string) =>
	s
		.toLocaleLowerCase('de-DE')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '');

/** Termin betrifft die Person: sie ist eingetragen oder ihr Name steht im Titel („Besuch bei Oma“) */
export function eventTouches(e: EventLike, p: VulnerablePerson): boolean {
	if (p.memberId && e.memberIds.includes(p.memberId)) return true;
	const name = fold(p.name).trim();
	if (name.length < 2) return false;
	return new RegExp(
		`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`,
		'u'
	).test(fold(e.title));
}

/**
 * Warnzeilen für die Eltern, wenn ein Kind krank ist: wer gefährdet ist und welche Termine mit
 * dieser Person in den Krankheitstagen anstehen.
 */
export function vulnerableWarnings(
	child: string,
	persons: VulnerablePerson[],
	events: EventLike[],
	when: (e: EventLike) => string
): string[] {
	return persons.map((p) => {
		const hits = events.filter((e) => eventTouches(e, p));
		return hits.length
			? `${p.name} ist gefährdet – ${hits
					.slice(0, 3)
					.map((e) => `„${e.title}“ (${when(e)})`)
					.join(', ')} lieber verschieben, solange ${child} krank ist.`
			: `${p.name} ist gefährdet – Besuche lieber verschieben, solange ${child} krank ist.`;
	});
}
