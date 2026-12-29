/**
 * Für die Kleinen (P12): Vorlesen für Nichtleser, Sprachruhe ab der Schlafenszeit und das
 * Medienzeit-Konto. Reine Logik.
 */

/** Was das Tablet vorliest: ohne Emojis und doppelte Leerzeichen, nicht endlos lang */
export function readable(text: string, max = 160): string {
	const clean = text
		.replace(/\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|[\u{1F3FB}-\u{1F3FF}]/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	if (clean.length <= max) return clean;
	const cut = clean.slice(0, max);
	return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20))} …`;
}

/** Bis wann die Nacht für die Sprachruhe gilt (danach ist Morgen) */
export const QUIET_UNTIL = '05:00';

/** Ist es nach der Schlafenszeit (bis in den frühen Morgen)? */
export function afterBedtime(bedtime: string | null | undefined, now: string): boolean {
	if (!bedtime || !/^\d{2}:\d{2}$/.test(bedtime)) return false;
	if (now < QUIET_UNTIL) return true;
	return now >= bedtime;
}

/** Für die Sprachruhe zählt die Nacht zum Vortag: um 1 Uhr ist noch „gestern Abend“ */
export function eveningOf(today: string, now: string, addDays: (d: string, n: number) => string) {
	return now < QUIET_UNTIL ? addDays(today, -1) : today;
}

export const QUIET_REPLY = 'Psst – jetzt ist Schlafenszeit. Gute Nacht!';

// ---------------------------------------------------------------------------
// Medienzeit-Konto

/** Sanduhr-Schritte in Minuten */
export const MEDIA_STEPS = [10, 15, 20, 30, 45, 60] as const;
export const MEDIA_WEEK_MAX = 1200;
export const MEDIA_ENTRY_MAX = 600;

/** Stand der Woche: Wochenkontingent plus alles, was dazukam oder verbraucht wurde */
export function mediaBalance(weekMinutes: number, entries: { minutes: number }[]): number {
	return weekMinutes + entries.reduce((sum, e) => sum + e.minutes, 0);
}

export function minutesText(minutes: number): string {
	const m = Math.max(0, Math.round(minutes));
	if (m < 60) return `${m} Min.`;
	const h = Math.floor(m / 60);
	const rest = m % 60;
	return rest ? `${h} Std. ${rest} Min.` : `${h} Std.`;
}

/** Gesprochen: „noch 1 Stunde und 15 Minuten“ */
export function minutesWords(minutes: number): string {
	const m = Math.max(0, Math.round(minutes));
	const h = Math.floor(m / 60);
	const rest = m % 60;
	const hours = h === 1 ? 'eine Stunde' : `${h} Stunden`;
	const mins = rest === 1 ? 'eine Minute' : `${rest} Minuten`;
	if (!h) return mins;
	return rest ? `${hours} und ${mins}` : hours;
}

/** Wie viel darf die Sanduhr laufen? Höchstens, was noch auf dem Konto ist */
export function mediaSteps(balance: number): number[] {
	return MEDIA_STEPS.filter((s) => s <= balance);
}
