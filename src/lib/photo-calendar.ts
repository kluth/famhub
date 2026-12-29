/**
 * Fotokalender (ON-19): je Monat ein Foto – die Familie stimmt per Daumen ab, Eltern legen
 * fest, und die Druckansicht liefert zwölf Kalenderblätter (als PDF speichern oder drucken).
 */
export type Candidate = { id: string; takenAt: string | null; votes: number; mine: boolean };

/** Welches Jahr planen wir? Ab September das nächste. */
export function calendarYear(today: string): number {
	const y = Number(today.slice(0, 4));
	return Number(today.slice(5, 7)) >= 9 ? y + 1 : y;
}

/** Das Foto des Monats: festgelegt, sonst das mit den meisten Daumen (bei Gleichstand das neuere) */
export function monthPhoto(candidates: readonly Candidate[], chosen: string | null): string | null {
	if (chosen) return chosen;
	const best = [...candidates]
		.filter((c) => c.votes > 0)
		.sort((a, b) => b.votes - a.votes || (b.takenAt ?? '').localeCompare(a.takenAt ?? ''))[0];
	return best?.id ?? null;
}

/** Kalenderblatt: Wochen ab Montag, leere Felder als null */
export function monthGrid(year: number, month: number): (number | null)[][] {
	const first = new Date(Date.UTC(year, month - 1, 1));
	const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
	const lead = (first.getUTCDay() + 6) % 7;
	const cells: (number | null)[] = [
		...Array.from({ length: lead }, () => null),
		...Array.from({ length: days }, (_, i) => i + 1)
	];
	while (cells.length % 7) cells.push(null);
	const weeks: (number | null)[][] = [];
	for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
	return weeks;
}

/** Geburtstage eines Monats als Tag → Namen */
export function birthdaysIn(
	people: readonly { name: string; birthday: string | null }[],
	month: number
): Record<number, string[]> {
	const out: Record<number, string[]> = {};
	for (const p of people) {
		if (!p.birthday || Number(p.birthday.slice(5, 7)) !== month) continue;
		const d = Number(p.birthday.slice(8, 10));
		(out[d] ??= []).push(p.name);
	}
	return out;
}
