import { localDate, localTime, zonedToUtc } from './time.js';

/**
 * Leise-/Call-Modus (P14): Jemand telefoniert oder ist im Meeting. Das Tablet antwortet bis
 * dahin nur auf dem Bildschirm, begrüßt nicht laut, und Kinder schicken eine stille Nachricht
 * statt zu rufen.
 */

/** Längstens 8 Stunden am Stück, damit niemand vergisst, ihn auszuschalten */
export const QUIET_MAX_MINUTES = 8 * 60;
/** Ohne Angabe: eine Stunde */
export const QUIET_DEFAULT_MINUTES = 60;

/** Stille Nachrichten vom Tablet an die Person im Call */
export const QUIET_PINGS = {
	question: { icon: '🙋', label: 'Kurze Frage', text: 'hat eine kurze Frage' },
	done: { icon: '✅', label: 'Bin fertig', text: 'ist fertig (Hausaufgaben, Zimmer …)' },
	hungry: { icon: '🍎', label: 'Hunger', text: 'hat Hunger' },
	urgent: { icon: '🚨', label: 'Dringend!', text: 'braucht dich dringend' }
} as const;
export type QuietPing = keyof typeof QUIET_PINGS;
export const isQuietPing = (v: unknown): v is QuietPing =>
	typeof v === 'string' && Object.hasOwn(QUIET_PINGS, v);

/**
 * Ende des Leise-Modus: eine Uhrzeit heute („bis 10 Uhr“) oder eine Dauer. Kleine Zahlen sind
 * Stunden („für 2“ → 2 Stunden), größere Minuten („45“). Ungültig oder vorbei → null.
 */
export function quietEnd(
	now: Date,
	timeZone: string,
	opts: { time?: string | null; amount?: number | null }
): Date | null {
	const limit = now.getTime() + QUIET_MAX_MINUTES * 60_000;
	if (opts.time) {
		if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(opts.time)) return null;
		const at = zonedToUtc(localDate(now, timeZone), opts.time, timeZone);
		if (at.getTime() <= now.getTime() || at.getTime() > limit) return null;
		return at;
	}
	const n = opts.amount ?? null;
	if (n !== null && (!Number.isFinite(n) || n <= 0)) return null;
	const minutes = n === null ? QUIET_DEFAULT_MINUTES : n <= 8 ? n * 60 : n;
	if (minutes > QUIET_MAX_MINUTES) return null;
	return new Date(now.getTime() + Math.round(minutes) * 60_000);
}

export type QuietState = { memberId: string | null; name: string | null; until: string };

/** Gilt der Leise-Modus gerade? */
export function quietActive(
	row: { quietUntil: Date | null; quietMemberId: string | null },
	now: Date,
	timeZone: string,
	nameOf: (id: string) => string | null
): QuietState | null {
	if (!row.quietUntil || row.quietUntil.getTime() <= now.getTime()) return null;
	return {
		memberId: row.quietMemberId,
		name: row.quietMemberId ? nameOf(row.quietMemberId) : null,
		until: localTime(row.quietUntil, timeZone)
	};
}

/** „Mama telefoniert bis 10:00 – bitte leise“ */
export function quietLine(q: Pick<QuietState, 'name' | 'until'>): string {
	return q.name
		? `${q.name} telefoniert bis ${q.until} – bitte leise`
		: `Leise bitte bis ${q.until}`;
}
