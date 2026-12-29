/**
 * Meilensteine und Erfolge-Wand je Kind (AM-09) mit Monatsrückblick: was das Kind erreicht
 * hat – eigene Meilensteine, Abzeichen, erledigte Aufgaben und Punkte im Monat.
 */
export const MILESTONE_ICONS = [
	'⭐',
	'🚲',
	'🏊',
	'📖',
	'🦷',
	'🎓',
	'🎵',
	'⚽',
	'🧩',
	'❤️'
] as const;

/** Vorschläge nach Alter (Jahre ab), damit Eltern nicht bei null anfangen */
export const MILESTONE_IDEAS: readonly { from: number; to: number; icon: string; title: string }[] =
	[
		{ from: 0, to: 2, icon: '🦷', title: 'Erster Zahn' },
		{ from: 0, to: 2, icon: '⭐', title: 'Erste Schritte allein' },
		{ from: 1, to: 3, icon: '❤️', title: 'Erstes Wort' },
		{ from: 2, to: 5, icon: '⭐', title: 'Trocken in der Nacht' },
		{ from: 3, to: 7, icon: '🚲', title: 'Fahrrad ohne Stützräder' },
		{ from: 4, to: 8, icon: '🏊', title: 'Seepferdchen geschafft' },
		{ from: 5, to: 8, icon: '⭐', title: 'Schuhe allein gebunden' },
		{ from: 5, to: 8, icon: '🦷', title: 'Erster Wackelzahn raus' },
		{ from: 6, to: 9, icon: '📖', title: 'Erstes Buch allein gelesen' },
		{ from: 6, to: 10, icon: '⭐', title: 'Uhr lesen können' },
		{ from: 7, to: 12, icon: '🏊', title: 'Bronze-Schwimmabzeichen' },
		{ from: 8, to: 13, icon: '⭐', title: 'Allein zur Schule' },
		{ from: 10, to: 16, icon: '🎓', title: 'Schulwechsel geschafft' }
	];

export function ideasForAge(age: number | null, taken: readonly string[], max = 4) {
	const seen = new Set(taken.map((t) => t.trim().toLowerCase()));
	return MILESTONE_IDEAS.filter(
		(i) => (age === null || (age >= i.from && age <= i.to)) && !seen.has(i.title.toLowerCase())
	).slice(0, max);
}

export type MonthFacts = {
	name: string;
	month: string;
	chores: number;
	points: number;
	badges: readonly string[];
	milestones: readonly string[];
};

const MONTHS = [
	'Januar',
	'Februar',
	'März',
	'April',
	'Mai',
	'Juni',
	'Juli',
	'August',
	'September',
	'Oktober',
	'November',
	'Dezember'
];

export function monthName(month: string): string {
	return MONTHS[Number(month.slice(5, 7)) - 1] ?? month;
}

/** Der Monatsrückblick in einem Absatz – für die Seite und zum Vorlesen */
export function monthReview(f: MonthFacts): string {
	const parts: string[] = [];
	if (f.milestones.length) parts.push(`${f.milestones.join(', ')}`);
	if (f.badges.length)
		parts.push(
			f.badges.length === 1 ? `Abzeichen „${f.badges[0]}“` : `${f.badges.length} Abzeichen`
		);
	if (f.chores) parts.push(`${f.chores} ${f.chores === 1 ? 'Aufgabe' : 'Aufgaben'} erledigt`);
	if (f.points) parts.push(`${f.points} Punkte gesammelt`);
	const when = `im ${monthName(f.month)}`;
	if (!parts.length) return `${f.name} hat ${when} noch nichts eingetragen – das kommt noch!`;
	const last = parts.pop();
	return `${f.name} ${when}: ${parts.length ? `${parts.join(', ')} und ${last}` : last}.`;
}
