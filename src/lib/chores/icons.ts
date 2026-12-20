/** Bildsymbole für Aufgaben – damit auch Kinder, die noch nicht lesen, sie erkennen. */
export const CHORE_TEMPLATES = [
	{ icon: '🛏️', title: 'Bett machen' },
	{ icon: '🪥', title: 'Zähne putzen' },
	{ icon: '🍽️', title: 'Tisch decken' },
	{ icon: '🧽', title: 'Tisch abräumen' },
	{ icon: '🧸', title: 'Zimmer aufräumen' },
	{ icon: '🗑️', title: 'Müll rausbringen' },
	{ icon: '🐶', title: 'Hund füttern' },
	{ icon: '🐱', title: 'Katze füttern' },
	{ icon: '🌱', title: 'Blumen gießen' },
	{ icon: '👕', title: 'Wäsche wegräumen' },
	{ icon: '🧺', title: 'Schmutzwäsche in den Korb' },
	{ icon: '🧹', title: 'Fegen' },
	{ icon: '🫧', title: 'Spülmaschine ausräumen' },
	{ icon: '🎒', title: 'Schultasche packen' },
	{ icon: '📚', title: 'Hausaufgaben' },
	{ icon: '📖', title: 'Lesen' },
	{ icon: '🎹', title: 'Instrument üben' },
	{ icon: '🚿', title: 'Duschen' },
	{ icon: '👟', title: 'Schuhe aufräumen' },
	{ icon: '🧥', title: 'Jacke aufhängen' },
	{ icon: '🥕', title: 'Beim Kochen helfen' },
	{ icon: '🚗', title: 'Auto ausräumen' },
	{ icon: '🪴', title: 'Garten helfen' },
	{ icon: '💤', title: 'Pünktlich ins Bett' }
] as const;

export const CHORE_ICONS = [...new Set(CHORE_TEMPLATES.map((t) => t.icon as string))].concat([
	'⭐',
	'🧼',
	'🪣',
	'🐟',
	'🐰',
	'🚲',
	'🛒',
	'🧃'
]);

export const REWARD_ICONS = [
	'📱',
	'🎮',
	'📺',
	'🍦',
	'🍫',
	'🎬',
	'🛝',
	'🧁',
	'🎁',
	'💶',
	'🌙',
	'🍕',
	'🎨',
	'⚽',
	'🏊',
	'🎡'
];

export const POINT_PRESETS = [1, 2, 5, 10, 20];
