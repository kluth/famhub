const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

type Spoken = { title: string; window: { end: string; daysLeft: number; overdue: boolean } | null };

/** Für die Sprachantwort: „Kaninchenstall, überfällig“ oder „Fahrrad ölen, Zeit bis Sonntag“ */
export function spokenChore(c: Spoken): string {
	const w = c.window;
	if (!w) return c.title;
	if (w.overdue) return `${c.title}, überfällig`;
	if (w.daysLeft <= 1) return `${c.title}, heute letzter Tag`;
	return `${c.title}, Zeit bis ${DAYS[new Date(`${w.end}T12:00:00Z`).getUTCDay()]}`;
}
