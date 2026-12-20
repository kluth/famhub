/** Gemeinsame Konstanten der Pinnwand (Client und Server). */
export const NOTE_COLORS = ['yellow', 'pink', 'blue', 'green'] as const;
export type NoteColorName = (typeof NOTE_COLORS)[number];

export const NOTE_STYLES: Record<NoteColorName, { bg: string; ring: string; label: string }> = {
	yellow: { bg: 'bg-amber-100', ring: 'ring-amber-300', label: 'Gelb' },
	pink: { bg: 'bg-pink-100', ring: 'ring-pink-300', label: 'Rosa' },
	blue: { bg: 'bg-sky-100', ring: 'ring-sky-300', label: 'Blau' },
	green: { bg: 'bg-lime-100', ring: 'ring-lime-300', label: 'Grün' }
};

export const POST_MAX_LENGTH = 500;

export const EXPIRY_OPTIONS = [
	{ value: 'none', label: 'Bleibt' },
	{ value: 'today', label: 'Nur heute' },
	{ value: '3d', label: '3 Tage' },
	{ value: '1w', label: '1 Woche' }
] as const;
export type ExpiryOption = (typeof EXPIRY_OPTIONS)[number]['value'];

/** Schnell-Emojis zum Antippen – besonders für Kinder, die noch nicht schreiben können. */
export const QUICK_EMOJIS = [
	'❤️',
	'👍',
	'😊',
	'😂',
	'🎉',
	'🙏',
	'🍕',
	'⚽',
	'🎂',
	'🐶',
	'🌞',
	'😴'
];
