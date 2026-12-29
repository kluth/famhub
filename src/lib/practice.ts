/**
 * Übe-Modus fürs Instrument (P21c): „Ich übe jetzt Klavier“ – das Tablet hört weg, bis
 * „fertig mit üben“ kommt, zählt die Minuten fürs Wochenziel und sagt die Notiz der Lehrkraft.
 */

export const PRACTICE_NOTE_MAX = 300;
/** Länger als so viele Minuten zählt eine Übe-Einheit nicht (vergessen auszuschalten) */
export const PRACTICE_MAX_MINUTES = 120;
/** Ohne „fertig“ hört das Tablet nach so vielen Minuten wieder zu */
export const PRACTICE_DEAF_MINUTES = 90;

/** Läuft gerade eine Übe-Einheit (Mikro taub)? */
export function practicing(startedAt: Date | null, planned: number | null, now: Date): boolean {
	if (!startedAt) return false;
	const limit = planned
		? Math.max(15, Math.min(PRACTICE_MAX_MINUTES, planned + 15))
		: PRACTICE_DEAF_MINUTES;
	return now.getTime() - startedAt.getTime() < limit * 60_000;
}

/** Geübte Minuten (mindestens 1, höchstens PRACTICE_MAX_MINUTES) */
export function practicedMinutes(startedAt: Date, now: Date): number {
	const m = Math.round((now.getTime() - startedAt.getTime()) / 60_000);
	return Math.min(PRACTICE_MAX_MINUTES, Math.max(1, m));
}

export function startText(
	name: string,
	instrument: string | null,
	minutes: number | null,
	note: string | null
) {
	const what = instrument ? `beim ${instrument}` : 'beim Üben';
	const span = minutes ? ` Der Timer läuft ${minutes} Minuten.` : '';
	const tip = note ? ` Denk dran: ${note}` : '';
	return `Viel Spaß ${what}, ${name}!${span}${tip} Ich höre jetzt weg – sag „fertig mit üben“, wenn du fertig bist.`;
}

/** „20 Minuten geübt – diese Woche 65 von 90 Minuten.“ */
export function stopText(minutes: number, week: number, goal: number): string {
	const head = `${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'} geübt`;
	if (!goal) return `${head} – diese Woche zusammen ${week} Minuten. Super!`;
	if (week >= goal) return `${head} – Wochenziel geschafft: ${week} von ${goal} Minuten! 🎉`;
	return `${head} – diese Woche ${week} von ${goal} Minuten. Noch ${goal - week} bis zum Ziel.`;
}

export function weekText(name: string, week: number, goal: number): string {
	if (!week) return `${name} hat diese Woche noch nicht geübt.`;
	return goal
		? `${name} hat diese Woche ${week} von ${goal} Minuten geübt.`
		: `${name} hat diese Woche ${week} Minuten geübt.`;
}
