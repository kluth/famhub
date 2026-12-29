/** Müll-Zuständigkeit (AM-03): wer bringt raus – ohne Datenbank, für Mitteilung und Sprache */
import type { WasteType } from './waste.js';

export type Duty = {
	type: WasteType;
	memberId: string | null;
	name: string | null;
	turnId: string | null;
	/** Die feste Person ist an dem Tag nicht da */
	absent: string | null;
};

/** Ein Satz für Mitteilung und Sprache: „Leo bringt raus.“ */
export function dutySentence(duties: readonly Duty[]): string | null {
	if (!duties.length) return null;
	const names = [...new Set(duties.map((d) => d.name).filter((n): n is string => !!n))];
	const away = [...new Set(duties.map((d) => d.absent).filter((n): n is string => !!n))];
	const parts: string[] = [];
	if (names.length)
		parts.push(`${names.join(' und ')} ${names.length > 1 ? 'bringen' : 'bringt'} raus.`);
	if (away.length)
		parts.push(
			`${away.join(' und ')} ${away.length > 1 ? 'sind' : 'ist'} nicht da – wer springt ein?`
		);
	return parts.join(' ') || null;
}
