/**
 * Themen für Live-Updates. Der Server meldet nur „Thema X hat sich geändert“,
 * der Client lädt daraufhin die passenden Daten neu (SvelteKit `invalidate`).
 */
export const LIVE_TOPICS = [
	'posts',
	'members',
	'family',
	'devices',
	'shopping',
	'chores',
	'calendar',
	'meals',
	'photos',
	'morning',
	'orga',
	'turns',
	/** Stundenplan, Abfahrten, Pakete */
	'travel',
	'health',
	/** Abstimmungen, Ausflüge, Wünsche, Sprachnachrichten, Abendroutine */
	'together',
	/** Einlernen von Gesicht/Stimme am Tablet */
	'enroll',
	/** Familien-Regelbuch und Strichliste */
	'rules',
	'gifts',
	/** Wer vor dem Tablet steht, Besuch und Party */
	'presence',
	/** Änderungsprotokoll */
	'log',
	/** Haushaltsbuch: Ausgaben, Rechnungen, Geräte */
	'money',
	/** Lern-Übungen am Tablet */
	'learn',
	/** Durchsage vom Handy aufs Tablet */
	'announce',
	/** Handy als Fernbedienung: Befehle liegen bereit (/kiosk/remote) */
	'remote'
] as const;
export type LiveTopic = (typeof LIVE_TOPICS)[number];

/** Schlüssel für `depends()` / `invalidate()` */
export function liveKey(topic: LiveTopic): `live:${LiveTopic}` {
	return `live:${topic}`;
}
