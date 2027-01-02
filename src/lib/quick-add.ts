/**
 * Das „＋“ unten rechts in der App: Neues anlegen, egal wo man gerade ist.
 * Was zur aktuellen Seite gehört, steht ganz unten – direkt über dem Daumen.
 */
export type QuickAdd = {
	key: string;
	label: string;
	icon: string;
	href: string;
	/** Nur Eltern dürfen das anlegen */
	parentOnly?: boolean;
};

export const QUICK_ADD: readonly QuickAdd[] = [
	{ key: 'event', label: 'Neuer Termin', icon: '📅', href: '/app/calendar/new' },
	{
		key: 'chore',
		label: 'Neue Aufgabe',
		icon: '✅',
		href: '/app/chores?neu=aufgabe',
		parentOnly: true
	},
	{ key: 'shopping', label: 'Auf die Einkaufsliste', icon: '🛒', href: '/app/shopping?neu=1' },
	{ key: 'note', label: 'Notiz an die Pinnwand', icon: '📝', href: '/app/board?neu=1' },
	{
		key: 'reminder',
		label: 'Morgen-Erinnerung',
		icon: '📌',
		href: '/app/morning?neu=erinnerung',
		parentOnly: true
	},
	{
		key: 'pack',
		label: 'Mitnehmen-Regel',
		icon: '🎒',
		href: '/app/morning?neu=mitnehmen',
		parentOnly: true
	},
	{
		key: 'acquisition',
		label: 'Neue Anschaffung',
		icon: '🛍️',
		href: '/app/anschaffungen?neu=anschaffung',
		parentOnly: true
	}
];

/** Pfad ohne Abfrage: „/app/chores?neu=aufgabe“ → „/app/chores“ */
const pathOf = (href: string) => href.split('?')[0];

/**
 * Einträge für diese Person und Seite: erlaubt (Rolle), die der Seite zuletzt (dicht am Knopf).
 * `mayOpen` prüft, ob die Rolle die Seite öffnen darf.
 */
export function quickAddFor(
	role: string,
	path: string,
	mayOpen: (role: string, path: string) => boolean
): QuickAdd[] {
	const allowed = QUICK_ADD.filter(
		(q) => (!q.parentOnly || role === 'parent') && mayOpen(role, pathOf(q.href))
	);
	// Bereich der Seite: „/app/calendar/new“ gehört zu „/app/calendar“
	const area = (q: QuickAdd) => pathOf(q.href).split('/').slice(0, 3).join('/');
	const here = (q: QuickAdd) => path === area(q) || path.startsWith(`${area(q)}/`);
	return [...allowed.filter((q) => !here(q)), ...allowed.filter(here)];
}
