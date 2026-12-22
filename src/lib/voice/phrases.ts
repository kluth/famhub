/**
 * Feste Ansagen, die das Tablet selbst kennt (nicht vom Server). Nur diese und die letzten
 * Antworten des Servers darf das Tablet vorlesen lassen – sonst ließe sich mit der
 * Sprachausgabe beliebiger Text auf Kosten des ElevenLabs-Kontos erzeugen.
 */
export const VOICE_PHRASES = {
	failed: 'Das hat leider nicht geklappt. Versuch es bitte noch einmal.',
	nothingHeard: 'Ich habe nichts gehört.',
	nothingHeardAgain: 'Ich habe nichts gehört. Frag mich einfach noch einmal.',
	timerDone: 'Die Zeit ist um!'
} as const;

/** Hörprobe in den Einstellungen */
export const VOICE_SAMPLE = 'Hallo! So klinge ich, wenn ich euch am Tablet antworte.';
