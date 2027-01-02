import { numberWord } from './text.js';

/**
 * Rhythmus aus dem gesprochenen Satz: „alle 2 Wochen“ → `weeks:2`, „alle 14 Tage“ →
 * `interval:14`, „jede Woche“ → `weekly`, „täglich“ → `daily`, „jeden Monat“ → `monthly`.
 * `w` sind die normalisierten Wörter (ä → ae), `skip` schon vergebene Stellen.
 */
export function spokenRhythm(
	w: string[],
	skip: ReadonlySet<number> = new Set()
): { value: string; used: number[] } | null {
	const free = (...at: number[]) => at.every((i) => i < w.length && !skip.has(i));
	for (let i = 0; i < w.length; i++) {
		if (!free(i)) continue;
		const single = SINGLE[w[i]];
		if (single) return { value: single, used: [i] };
		if (w[i] === 'alle' && free(i + 1, i + 2)) {
			const n = numberWord(w[i + 1]);
			const unit = w[i + 2];
			if (n !== null && n >= 1 && (unit === 'wochen' || unit === 'woche')) {
				return { value: n === 1 ? 'weekly' : `weeks:${Math.min(n, 52)}`, used: [i, i + 1, i + 2] };
			}
			if (n !== null && n >= 1 && (unit === 'tage' || unit === 'tag')) {
				return {
					value: n === 1 ? 'daily' : `interval:${Math.min(n, 365)}`,
					used: [i, i + 1, i + 2]
				};
			}
		}
		if ((w[i] === 'jede' || w[i] === 'jeden') && free(i + 1)) {
			const unit = EVERY[w[i + 1]];
			if (unit) return { value: unit, used: [i, i + 1] };
		}
		// „einmal pro Woche“, „einmal die Woche“, „einmal im Monat“
		if (w[i] === 'einmal' && free(i + 1, i + 2) && ['pro', 'die', 'im', 'in'].includes(w[i + 1])) {
			const at = w[i + 2] === 'der' && free(i + 3) ? i + 3 : i + 2;
			const unit = EVERY[w[at]];
			if (unit && unit !== 'daily')
				return { value: unit, used: Array.from({ length: at - i + 1 }, (_, k) => i + k) };
		}
	}
	return null;
}

const SINGLE: Record<string, string> = {
	taeglich: 'daily',
	woechentlich: 'weekly',
	monatlich: 'monthly',
	zweiwoechentlich: 'weeks:2',
	vierzehntaegig: 'weeks:2',
	vierzehntaeglich: 'weeks:2'
};

const EVERY: Record<string, string> = {
	tag: 'daily',
	woche: 'weekly',
	monat: 'monthly'
};

/** `weeks:2` → Felder für das Aufgaben-Formular */
export function rhythmFields(value: string): {
	recurrence: string;
	everyWeeks?: string;
	everyDays?: string;
} {
	const [recurrence, n] = value.split(':');
	if (recurrence === 'weeks') return { recurrence, everyWeeks: n };
	if (recurrence === 'interval') return { recurrence, everyDays: n };
	return { recurrence };
}

/** Für die Antwort: „alle 2 Wochen, irgendwann in der Woche“ */
export function rhythmWords(value: string): string {
	const [recurrence, n] = value.split(':');
	switch (recurrence) {
		case 'weeks':
			return `alle ${n} Wochen, irgendwann in der Woche`;
		case 'interval':
			return `alle ${n} Tage`;
		case 'weekly':
			return 'einmal pro Woche, irgendwann in der Woche';
		case 'monthly':
			return 'einmal im Monat';
		default:
			return 'jeden Tag';
	}
}
