/**
 * „Was ist neu?“ – kurze Hinweise nach einem Update, in der App für Erwachsene. Neueste zuerst.
 * Ein Eintrag erscheint, bis die Person ihn als gelesen markiert.
 */
export type NewsEntry = {
	/** Tag der Veröffentlichung (UTC), JJJJ-MM-TT */
	date: string;
	title: string;
	text: string;
	/** Optionaler Link in der App */
	href?: string;
};

export const NEWS: NewsEntry[] = [
	{
		date: '2026-12-27',
		title: 'Fotos: wer drauf ist, merken, Jahresrückblick',
		text: 'Tippe ein Foto an: markiere, wer drauf ist, merke besondere Momente oder blende es aus. Wer auf einem Foto ist, kann „Bitte nicht zeigen“ sagen. Neu unter Mehr: der Jahresrückblick.',
		href: '/app/photos'
	},
	{
		date: '2026-12-27',
		title: 'Tablet: Erkennung, Akku und Putz-Modus',
		text: 'Das Tablet lernt Gesichter und Stimmen nach, warnt bei leerem Akku und kennt einen Verkleidungstag. Wer krank ist, bestätigt die Anmeldung am Handy. „Putzmodus“ sperrt eine Minute lang das Tippen.',
		href: '/app/settings#anmeldung'
	},
	{
		date: '2026-12-27',
		title: 'Betrieb: Sicherung vor Updates und KI-Status',
		text: 'Vor jedem Update sichert FamHub die Datenbank. Unter Einstellungen → Verstehen siehst du, was die KI diesen Monat gekostet hat, und kannst eine Obergrenze setzen.',
		href: '/app/settings#ki-status'
	},
	{
		date: '2026-12-27',
		title: 'Mehr Schutz am Tablet',
		text: 'Medizin hakt am Tablet nur Mama oder Papa ab, Sprachnachrichten hört nur, für wen sie sind, und ein Foto vor der Kamera meldet niemanden mehr an. Pakete lassen sich als „Geschenk“ markieren.'
	},
	{
		date: '2026-12-20',
		title: 'Neues Tablet-Design: Kacheln',
		text: 'Die Startseite am Tablet zeigt alles in großen, farbigen Kacheln – zum Blättern unten auf die Punkte tippen.'
	}
];

/** Ungelesene Einträge: am Tag ihres Datums (0 Uhr UTC) nach `seenAt` erschienen */
export function unreadNews(seenAt: Date, news = NEWS, max = 3): NewsEntry[] {
	return news.filter((n) => Date.parse(`${n.date}T00:00:00Z`) > seenAt.getTime()).slice(0, max);
}
