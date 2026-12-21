/** Gemeinsame Konstanten der Pinnwand (Client und Server). */
export const NOTE_COLORS = ['yellow', 'pink', 'blue', 'green'] as const;
export type NoteColorName = (typeof NOTE_COLORS)[number];

export const NOTE_STYLES: Record<
	NoteColorName,
	{ bg: string; ring: string; dot: string; label: string }
> = {
	yellow: {
		bg: 'bg-note-yellow-soft',
		ring: 'border-note-yellow/45',
		dot: 'bg-note-yellow',
		label: 'Gelb'
	},
	pink: {
		bg: 'bg-note-pink-soft',
		ring: 'border-note-pink/45',
		dot: 'bg-note-pink',
		label: 'Rosa'
	},
	blue: {
		bg: 'bg-note-blue-soft',
		ring: 'border-note-blue/45',
		dot: 'bg-note-blue',
		label: 'Blau'
	},
	green: {
		bg: 'bg-note-green-soft',
		ring: 'border-note-green/45',
		dot: 'bg-note-green',
		label: 'Grün'
	}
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
