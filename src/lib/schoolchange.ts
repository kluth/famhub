/**
 * Schulwechsel (P13): Schulen zur Auswahl je Kind mit Schulweg, Tag der offenen Tür,
 * Anmeldefrist und Notizen – auch vom Kind – plus eine kleine Checkliste. Reine Logik.
 */

export const NAME_MAX = 60;
export const WAY_MAX = 120;
export const NOTE_MAX = 600;
export const MAX_OPTIONS = 12;

export const CHANGE_CHECKS = [
	{ key: 'look', label: 'Schulen anschauen (Tag der offenen Tür)' },
	{ key: 'way', label: 'Schulweg einmal zusammen ausprobieren' },
	{ key: 'decide', label: 'Gemeinsam mit dem Kind entscheiden' },
	{ key: 'papers', label: 'Unterlagen: Zeugnis, Geburtsurkunde, Passfoto' },
	{ key: 'register', label: 'Angemeldet' },
	{ key: 'confirm', label: 'Zusage erhalten' },
	{ key: 'ticket', label: 'Schülerticket, Bücher und Material' }
] as const;
export type CheckKey = (typeof CHANGE_CHECKS)[number]['key'];

export function isCheckKey(value: string): value is CheckKey {
	return CHANGE_CHECKS.some((c) => c.key === value);
}

export type OptionInput = {
	name: string;
	way: string;
	wayMinutes: number | null;
	openDay: string | null;
	openTime: string | null;
	registerBy: string | null;
	parentNote: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Formularwerte prüfen; wirft mit verständlicher Meldung */
export function parseOption(get: (key: string) => string): OptionInput {
	const name = get('name').trim().replace(/\s+/g, ' ');
	if (!name) throw new Error('Wie heißt die Schule?');
	if (name.length > NAME_MAX) throw new Error(`Der Name darf höchstens ${NAME_MAX} Zeichen haben.`);
	const way = get('way').trim().slice(0, WAY_MAX);
	const minutesRaw = get('wayMinutes').trim();
	let wayMinutes: number | null = null;
	if (minutesRaw) {
		const n = Number(minutesRaw);
		if (!Number.isInteger(n) || n < 1 || n > 180) {
			throw new Error('Der Schulweg: bitte Minuten zwischen 1 und 180.');
		}
		wayMinutes = n;
	}
	const day = (key: string) => {
		const v = get(key).trim();
		if (!v) return null;
		if (!DATE.test(v)) throw new Error('Bitte ein gültiges Datum wählen.');
		return v;
	};
	const openDay = day('openDay');
	const t = get('openTime').trim();
	if (t && !TIME.test(t)) throw new Error('Bitte eine Uhrzeit wie 09:30.');
	return {
		name,
		way,
		wayMinutes,
		openDay,
		openTime: openDay && t ? t : null,
		registerBy: day('registerBy'),
		parentNote: get('parentNote').trim().slice(0, NOTE_MAX)
	};
}

/** Daumen des Kindes: -1, 0 oder 1 */
export function parseVote(value: string): -1 | 0 | 1 {
	return value === '1' ? 1 : value === '-1' ? -1 : 0;
}

type OptionLike = { openDay: string | null; registerBy: string | null; name: string };

/** Was steht als Nächstes an? Tag der offenen Tür oder Anmeldefrist ab heute */
export function nextStep(o: OptionLike, today: string): { day: string; label: string } | null {
	const steps = [
		o.openDay && o.openDay >= today ? { day: o.openDay, label: 'Tag der offenen Tür' } : null,
		o.registerBy && o.registerBy >= today ? { day: o.registerBy, label: 'Anmeldung bis' } : null
	].filter((s): s is { day: string; label: string } => !!s);
	return steps.toSorted((a, b) => a.day.localeCompare(b.day))[0] ?? null;
}

/** Schulen mit dem nächsten Schritt zuerst, ohne Schritt nach Name */
export function sortOptions<T extends OptionLike>(list: T[], today: string): T[] {
	return list.toSorted((a, b) => {
		const x = nextStep(a, today)?.day ?? '9999';
		const y = nextStep(b, today)?.day ?? '9999';
		return x === y ? a.name.localeCompare(b.name, 'de') : x.localeCompare(y);
	});
}
