/**
 * Barrierefreiheitsprofil je Person (P14): größere Schrift, langsamer und lauter sprechen,
 * Antworten länger zeigen. Gilt in der App für die angemeldete Person und am Tablet, solange sie
 * erkannt ist.
 */

/** Schriftgröße in Prozent */
export const TEXT_SCALES = [
	{ value: 100, label: 'Normal' },
	{ value: 125, label: 'Groß' },
	{ value: 150, label: 'Sehr groß' }
] as const;

/** Sprechtempo „langsamer“ */
export const SLOW_SPEECH = 0.8;
/** Verstärkung „lauter“ (Server-Stimme am Tablet) */
export const LOUD_GAIN = 1.8;

export type A11yProfile = { textScale: number; slowSpeech: boolean; loudSpeech: boolean };

export const NO_PROFILE: A11yProfile = { textScale: 100, slowSpeech: false, loudSpeech: false };

export function isTextScale(n: number): boolean {
	return TEXT_SCALES.some((s) => s.value === n);
}

/** Aus einem Formular (Felder textScale, slowSpeech, loudSpeech) */
export function parseA11y(form: FormData): A11yProfile {
	const scale = Number(form.get('textScale'));
	return {
		textScale: isTextScale(scale) ? scale : 100,
		slowSpeech: form.get('slowSpeech') === 'on',
		loudSpeech: form.get('loudSpeech') === 'on'
	};
}

/** Hat die Person überhaupt etwas eingestellt? */
export function hasProfile(p: A11yProfile | null | undefined): boolean {
	return !!p && (p.textScale !== 100 || p.slowSpeech || p.loudSpeech);
}

/** Wie lange eine Antwort am Tablet stehen bleibt: mit Profil doppelt so lange */
export function replyHoldMs(base: number, p: A11yProfile | null | undefined): number {
	return hasProfile(p) ? base * 2 : base;
}
