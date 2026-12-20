/**
 * Besondere Tage: Geburtstage und Countdowns. Reine Logik, im Browser und auf dem Server nutzbar.
 */
import { dayNumber } from '#lib/chores/schedule.js';

export type SpecialKind = 'once' | 'yearly' | 'birthday';

export type SpecialSource = {
	/** Eindeutig je Quelle, z. B. `member:<id>` oder `countdown:<id>` */
	key: string;
	title: string;
	icon: string;
	/** YYYY-MM-DD; bei Geburtstagen mit Geburtsjahr */
	date: string;
	kind: SpecialKind;
	memberId?: string | null;
};

export type UpcomingDay = SpecialSource & {
	/** Nächstes Datum, an dem der Tag stattfindet */
	on: string;
	/** Tage bis dahin (0 = heute) */
	days: number;
	/** Alter bzw. Jahrestag an diesem Datum (nur jährliche Tage) */
	years: number | null;
};

export const COUNTDOWN_ICONS = [
	'🎂',
	'🎉',
	'🏖️',
	'✈️',
	'🎄',
	'🐣',
	'🎃',
	'🎒',
	'⚽',
	'🎁',
	'💍',
	'🏕️',
	'🎢',
	'👵',
	'👴',
	'⭐'
];

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDate(value: string): boolean {
	const m = DATE.exec(value);
	if (!m) return false;
	const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
	return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function isLeap(year: number) {
	return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Monat/Tag in einem bestimmten Jahr; der 29. Februar fällt in Nicht-Schaltjahren auf den 28. */
function inYear(date: string, year: number): string {
	const [, , mm, dd] = DATE.exec(date)!;
	const day = mm === '02' && dd === '29' && !isLeap(year) ? '28' : dd;
	return `${year}-${mm}-${day}`;
}

/** Nächstes Vorkommen ab `today` (einschließlich) oder null, wenn ein einmaliger Tag vorbei ist. */
export function nextOccurrence(source: Pick<SpecialSource, 'date' | 'kind'>, today: string) {
	if (!isValidDate(source.date)) return null;
	if (source.kind === 'once') return source.date >= today ? source.date : null;
	const year = Number(today.slice(0, 4));
	const thisYear = inYear(source.date, year);
	return thisYear >= today ? thisYear : inYear(source.date, year + 1);
}

export function upcomingDays(sources: SpecialSource[], today: string, horizonDays: number) {
	const result: UpcomingDay[] = [];
	for (const s of sources) {
		const on = nextOccurrence(s, today);
		if (!on) continue;
		const days = dayNumber(on) - dayNumber(today);
		if (days > horizonDays) continue;
		const years = s.kind === 'once' ? null : Number(on.slice(0, 4)) - Number(s.date.slice(0, 4));
		result.push({ ...s, on, days, years: years !== null && years > 0 ? years : null });
	}
	return result.sort((a, b) => a.days - b.days || a.title.localeCompare(b.title, 'de'));
}

/** Für Kinder: „Heute!“, „Morgen“ oder „Noch 5× schlafen“. */
export function sleepLabel(days: number): string {
	if (days === 0) return 'Heute! 🎉';
	if (days === 1) return 'Morgen';
	return `Noch ${days}× schlafen`;
}

/** „Lina wird 7“, „Hochzeitstag (10.)“ oder nur der Titel. */
export function specialTitle(d: Pick<UpcomingDay, 'title' | 'kind' | 'years'>): string {
	if (d.kind === 'birthday')
		return d.years ? `${d.title} wird ${d.years}` : `${d.title} hat Geburtstag`;
	if (d.kind === 'yearly' && d.years) return `${d.title} (${d.years}.)`;
	return d.title;
}

/** Text für die Push-Mitteilung am Vorabend. */
export function eveningNotice(d: Pick<UpcomingDay, 'title' | 'kind' | 'years' | 'icon'>) {
	if (d.kind === 'birthday') {
		return {
			title: `🎂 Morgen hat ${d.title} Geburtstag`,
			body: d.years ? `${d.title} wird ${d.years}. Geschenk schon eingepackt?` : 'Nicht vergessen!'
		};
	}
	return { title: `${d.icon} Morgen: ${specialTitle(d)}`, body: 'Nur noch einmal schlafen!' };
}

export const KIND_LABELS: Record<SpecialKind, string> = {
	once: 'Einmalig',
	yearly: 'Jedes Jahr',
	birthday: 'Geburtstag'
};
