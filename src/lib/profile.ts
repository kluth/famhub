/** Auswahl an Avataren – bewusst bildhaft, damit auch Kleinkinder ihr Profil erkennen. */
export const AVATARS = [
	'🦊',
	'🐻',
	'🐼',
	'🐨',
	'🐯',
	'🦁',
	'🐸',
	'🐵',
	'🐰',
	'🐶',
	'🐱',
	'🦄',
	'🐲',
	'🐧',
	'🦉',
	'🐢',
	'🐙',
	'🦋',
	'🐝',
	'🐞',
	'🚀',
	'⚽',
	'🌈',
	'⭐'
] as const;

/** Personenfarben (Kalender, Aufgaben). Ausreichend Kontrast zu weißer Schrift. */
export const COLORS = [
	'#e11d48',
	'#ea580c',
	'#ca8a04',
	'#16a34a',
	'#0d9488',
	'#0284c7',
	'#4f46e5',
	'#9333ea',
	'#c026d3',
	'#57534e'
] as const;

export const PIN_PATTERN = /^\d{4,6}$/;
/** Dasselbe Muster für das HTML-Attribut `pattern` */
export const PIN_HTML_PATTERN = '[0-9]{4,6}';

export function isValidAvatar(value: string): boolean {
	return (AVATARS as readonly string[]).includes(value);
}

export function isValidColor(value: string): boolean {
	return (COLORS as readonly string[]).includes(value);
}

/** Schlägt Avatar und Farbe vor, die in der Familie noch nicht vergeben sind. */
export function suggestProfile(existing: { avatar: string; color: string }[]) {
	const usedAvatars = new Set(existing.map((m) => m.avatar));
	const usedColors = new Set(existing.map((m) => m.color));
	return {
		avatar: AVATARS.find((a) => !usedAvatars.has(a)) ?? AVATARS[existing.length % AVATARS.length],
		color: COLORS.find((c) => !usedColors.has(c)) ?? COLORS[existing.length % COLORS.length]
	};
}
