/**
 * Wiederkehrende Tage aus dem Satz: „jeden Montag“, „montags und donnerstags“,
 * „werktags“, „jeden Morgen“ → Wochentage 1 (Mo) bis 7 (So).
 * `w` sind die normalisierten Wörter (ä → ae), `skip` schon vergebene Stellen.
 */
const NAMES = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag'];

/** „montags“ → 1, „jeden montag“ → 1 (mit `every`), „montagmorgen“ → 1 */
function dayOf(word: string, every: boolean): number | null {
	const base = word.replace(/(morgen|frueh|frueh)$/, '');
	for (let i = 0; i < NAMES.length; i++) {
		if (base === `${NAMES[i]}s` || (every && base === NAMES[i])) return i + 1;
	}
	return null;
}

const ALL: Record<string, number[]> = {
	werktags: [1, 2, 3, 4, 5],
	taeglich: [1, 2, 3, 4, 5, 6, 7]
};

export function spokenWeekdays(
	w: string[],
	skip: ReadonlySet<number> = new Set()
): { days: number[]; used: number[] } | null {
	const free = (i: number) => i < w.length && !skip.has(i);
	const days = new Set<number>();
	const used: number[] = [];
	for (let i = 0; i < w.length; i++) {
		if (!free(i)) continue;
		if (ALL[w[i]]) {
			ALL[w[i]].forEach((d) => days.add(d));
			used.push(i);
			continue;
		}
		// „jeden Morgen“, „jeden Tag“, „jeden Werktag“
		if ((w[i] === 'jeden' || w[i] === 'jede') && free(i + 1)) {
			const next = w[i + 1];
			if (next === 'morgen' || next === 'tag') {
				[1, 2, 3, 4, 5, 6, 7].forEach((d) => days.add(d));
				used.push(i, i + 1);
				i++;
				continue;
			}
			if (next === 'werktag') {
				[1, 2, 3, 4, 5].forEach((d) => days.add(d));
				used.push(i, i + 1);
				i++;
				continue;
			}
			const d = dayOf(next, true);
			if (d) {
				days.add(d);
				used.push(i, i + 1);
				i++;
				// „jeden Montag und Donnerstag“
				while (free(i + 2) && w[i + 1] === 'und' && dayOf(w[i + 2], true)) {
					days.add(dayOf(w[i + 2], true)!);
					used.push(i + 1, i + 2);
					i += 2;
				}
				continue;
			}
		}
		const d = dayOf(w[i], false);
		if (d) {
			days.add(d);
			used.push(i);
			// „montags und donnerstags“ – das „und“ dazwischen gehört dazu
			if (free(i - 1) && w[i - 1] === 'und' && used.includes(i - 2)) used.push(i - 1);
		}
	}
	if (!days.size) return null;
	return { days: [...days].sort((a, b) => a - b), used: used.sort((a, b) => a - b) };
}

const SHORT = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

/** Für die Antwort: „jeden Montag“, „jeden Montag und Donnerstag“, „werktags“, „jeden Tag“ */
export function weekdaysWords(days: readonly number[]): string {
	if (days.length === 7) return 'jeden Tag';
	if (days.length === 5 && days.every((d, i) => d === i + 1)) return 'werktags';
	const names = days.map((d) => SHORT[d - 1]);
	const list =
		names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}` : names[0];
	return `jeden ${list}`;
}
