/**
 * Warengruppen in typischer Gang-Reihenfolge eines deutschen Supermarkts.
 * Pro Liste kann die Reihenfolge angepasst werden (eigener Laden).
 */
export const CATEGORIES = [
	{ key: 'obst_gemuese', label: 'Obst & Gemüse', icon: '🥦' },
	{ key: 'backwaren', label: 'Brot & Backwaren', icon: '🥖' },
	{ key: 'kuehlregal', label: 'Milch, Käse & Kühlregal', icon: '🧀' },
	{ key: 'fleisch_fisch', label: 'Fleisch, Wurst & Fisch', icon: '🥩' },
	{ key: 'fruehstueck', label: 'Frühstück & Aufstriche', icon: '☕' },
	{ key: 'vorrat', label: 'Nudeln, Reis & Vorrat', icon: '🥫' },
	{ key: 'gewuerze_backen', label: 'Gewürze, Öl & Backen', icon: '🧂' },
	{ key: 'suesses', label: 'Süßes & Snacks', icon: '🍫' },
	{ key: 'tiefkuehl', label: 'Tiefkühl', icon: '🧊' },
	{ key: 'getraenke', label: 'Getränke', icon: '🥤' },
	{ key: 'drogerie', label: 'Drogerie & Hygiene', icon: '🧴' },
	{ key: 'haushalt', label: 'Haushalt & Putzen', icon: '🧽' },
	{ key: 'baby_tier', label: 'Baby & Tier', icon: '🐾' },
	{ key: 'sonstiges', label: 'Sonstiges', icon: '📦' }
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]['key'];
export const CATEGORY_KEYS: CategoryKey[] = CATEGORIES.map<CategoryKey>((c) => c.key);
export const DEFAULT_CATEGORY: CategoryKey = 'sonstiges';

export function isCategory(value: string): value is CategoryKey {
	return (CATEGORY_KEYS as string[]).includes(value);
}

export function categoryInfo(key: string) {
	return CATEGORIES.find((c) => c.key === key) ?? CATEGORIES[CATEGORIES.length - 1];
}

/** Vollständige Reihenfolge: gespeicherte Reihenfolge + fehlende Kategorien hinten anhängen. */
export function normalizeOrder(order: string[] | null | undefined): CategoryKey[] {
	const seen = new Set<CategoryKey>();
	const result: CategoryKey[] = [];
	for (const key of order ?? []) {
		if (isCategory(key) && !seen.has(key)) {
			seen.add(key);
			result.push(key);
		}
	}
	for (const key of CATEGORY_KEYS) if (!seen.has(key)) result.push(key);
	return result;
}
