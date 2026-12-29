/**
 * Mehrere benannte Timer (P10): „Wie lange noch Kuchen?“, „Stopp den Nudel-Timer“.
 */
import { fold } from '#lib/voice/text.js';
import { durationWords } from '#lib/voice/say.js';

/** So viele Timer laufen höchstens gleichzeitig auf einem Tablet */
export const MAX_TIMERS = 6;

export type TimerLike = { id: string; label: string; endsAt: number };

const words = (text: string) =>
	text
		.split(/[^\p{L}\p{N}]+/u)
		.map(fold)
		.filter(Boolean);

/** Gleicher Name: ein neuer Timer ersetzt den alten (auch ohne Namen) */
export const sameTimer = (a: string, b: string) => words(a).join(' ') === words(b).join(' ');

/** Timer, deren Name zum Gesagten passt („kuchen“ findet „Kuchen backen“, „nudel“ findet „Nudeln“) */
export function matchTimers<T extends TimerLike>(timers: T[], query: string | null): T[] {
	const q = query ? words(query) : [];
	if (!q.length) return timers;
	return timers.filter((t) => {
		const label = words(t.label);
		return q.some((x) => label.some((l) => l.startsWith(x.slice(0, 4)) || x.startsWith(l)));
	});
}

/** Restzeit gerundet: unter einer Minute in Sekunden, sonst in ganzen Minuten */
export function leftWords(ms: number): string {
	const s = Math.max(0, Math.ceil(ms / 1000));
	if (s < 60) return durationWords(s);
	return durationWords(Math.round(s / 60) * 60);
}

/** „Kuchen: noch 12 Minuten.“ / „Noch 12 Minuten.“ */
export function timerLeftText(t: TimerLike, now: number): string {
	const left = t.endsAt - now;
	if (left <= 0) return t.label ? `${t.label} ist fertig!` : 'Die Zeit ist um!';
	return t.label ? `${t.label}: noch ${leftWords(left)}.` : `Noch ${leftWords(left)}.`;
}

/** Antwort auf „Wie lange noch …?“ */
export function timerQueryText(timers: TimerLike[], query: string | null, now: number): string {
	if (!timers.length) return 'Gerade läuft kein Timer.';
	const hits = matchTimers(timers, query);
	if (!hits.length) {
		return `Einen Timer „${query}“ finde ich nicht. Es läuft: ${timers.map((t) => t.label || 'Timer').join(', ')}.`;
	}
	return hits
		.toSorted((a, b) => a.endsAt - b.endsAt)
		.map((t) => timerLeftText(t, now))
		.join(' ');
}
