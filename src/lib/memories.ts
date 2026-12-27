/**
 * Erinnerungen mit Feingefühl und Jahresrückblick: welche Termine taugen für „Heute vor einem
 * Jahr“, welche Fotos dürfen gezeigt werden, wie lange Fotos bleiben, was ein Jahr ausmacht.
 */

/** Wörter, bei denen ein Termin nicht als Erinnerung taugt (Gesundheit, Trauer) */
const SENSITIVE =
	/(arzt|ärzt|aerzt|klinik|krankenhaus|notaufnahme|\bop\b|operation|therapie|physio|ergo|logopäd|impf|untersuchung|vorsorge|reha|psych|zahnspange|kieferorth|blutabnahme|beerdigung|trauer|beisetzung|todestag|gedenk|sterbe|hospiz|friedhof|scheidung|anwalt|gericht|jugendamt)/i;

export function sensitiveTitle(title: string): boolean {
	return SENSITIVE.test(title);
}

/** Termin als Erinnerung: keine Serien (jede Woche Turnen ist keine Erinnerung), nichts Heikles */
export function memoryWorthyEvent(e: { title: string; recurring: boolean }): boolean {
	return !e.recurring && !sensitiveTitle(e.title);
}

/** Darf das Foto im Bildschirmschoner und im Rückblick erscheinen? */
export function photoShown(p: { hidden: boolean; veto: readonly string[] }): boolean {
	return !p.hidden && p.veto.length === 0;
}

/** Aufbewahrung der Fotos in Monaten (null = für immer) */
export const PHOTO_KEEP_MONTHS = [null, 12, 24, 36, 60] as const;
export type PhotoKeep = (typeof PHOTO_KEEP_MONTHS)[number];

export function parsePhotoKeep(value: unknown): PhotoKeep | undefined {
	if (value === '' || value === 'never' || value === null) return null;
	const n = Number(value);
	return (PHOTO_KEEP_MONTHS as readonly (number | null)[]).includes(n)
		? (n as PhotoKeep)
		: undefined;
}

export function keepLabel(months: PhotoKeep): string {
	if (months === null) return 'für immer';
	return months % 12 === 0
		? `${months / 12} ${months === 12 ? 'Jahr' : 'Jahre'}`
		: `${months} Monate`;
}

/** Fotos, die vor diesem Zeitpunkt aufgenommen wurden, werden gelöscht (gemerkte nicht) */
export function keepCutoff(now: Date, months: number): Date {
	const d = new Date(now);
	d.setUTCMonth(d.getUTCMonth() - months);
	return d;
}

/** Kennzahlen eines Jahres */
export type YearStats = {
	events: number;
	choresDone: number;
	/** Verdiente Punkte je Mitglied (Name → Punkte), absteigend */
	points: { name: string; points: number }[];
	meals: number;
	/** Häufigste Gerichte */
	topDishes: { title: string; times: number }[];
	photos: number;
	outings: number;
	/** Gemerkte Momente (Foto-IDs), höchstens 12 */
	moments: string[];
};

/** Ein paar Sätze für den Rückblick (auch zum Vorlesen) */
export function yearSummary(year: number, s: YearStats): string[] {
	const lines: string[] = [];
	const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
	if (s.events) lines.push(`${n(s.events, 'Termin', 'Termine')} im Kalender.`);
	if (s.choresDone) lines.push(`${n(s.choresDone, 'Aufgabe', 'Aufgaben')} erledigt.`);
	const top = s.points[0];
	if (top && top.points > 0) lines.push(`Die meisten Punkte: ${top.name} mit ${top.points}.`);
	if (s.topDishes[0]) {
		const d = s.topDishes[0];
		lines.push(`Am liebsten gegessen: ${d.title} (${d.times}×).`);
	}
	if (s.outings) lines.push(`${n(s.outings, 'Ausflug', 'Ausflüge')} gemacht.`);
	if (s.photos) lines.push(`${n(s.photos, 'Foto', 'Fotos')} gesammelt.`);
	if (!lines.length) lines.push(`Für ${year} ist noch nichts gesammelt.`);
	return lines;
}

/** Silvester-Hinweis ab 17 Uhr Ortszeit am 31.12. */
export function isReviewTime(localDay: string, hour: number): boolean {
	return localDay.endsWith('-12-31') && hour >= 17;
}
