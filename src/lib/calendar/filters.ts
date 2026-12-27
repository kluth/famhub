/**
 * Termine ausblenden: Regeln „Titel enthält …“.
 *
 * - `private`: Nur die Person sieht den Termin, der die Regel gehört – in ihrer App.
 *   Nicht am Tablet, nicht bei den anderen. Gilt nur für ihre eigenen Kalender
 *   (selbst verbundenes Google-Konto oder ihr zugeordneter Kalender), damit niemand
 *   fremde Termine verstecken kann.
 * - `kiosk`: Nur am Tablet ausgeblendet, in der App sehen ihn alle. Gilt für alle Kalender.
 */

export const FILTER_SCOPES = ['private', 'kiosk'] as const;
export type FilterScope = (typeof FILTER_SCOPES)[number];

export type CalendarFilter = { memberId: string; pattern: string; scope: FilterScope };

/**
 * Wer schaut? Das Tablet oder ein bestimmtes Familienmitglied in der App. Am Tablet zählt für
 * „Geheim vor …“ und Privates, wer angemeldet ist und wer im Raum steht (ohne Angabe: niemand).
 */
export type Viewer =
	| { kind: 'kiosk'; activeId?: string | null; present?: readonly string[]; strangers?: boolean }
	| { kind: 'member'; memberId: string };

/** Was die Regeln von einem Termin brauchen */
export type FilterTarget = {
	title: string;
	/** Wem gehört der Kalender? Konto-Inhaber, sonst die zugeordnete Person */
	ownerId: string | null;
};

export const PATTERN_MIN = 2;
export const PATTERN_MAX = 100;
/** Höchstzahl Regeln pro Person */
export const FILTERS_MAX = 50;

/** Für den Vergleich: Groß/klein egal, Leerraum zusammengefasst, Sonderformen vereinheitlicht */
export function normalize(text: string): string {
	return text.normalize('NFKC').toLocaleLowerCase('de-DE').replace(/\s+/g, ' ').trim();
}

/** Eingegebenen Suchtext prüfen; null = ungültig */
export function parsePattern(input: string): string | null {
	const pattern = input.replace(/\s+/g, ' ').trim();
	if (pattern.length < PATTERN_MIN || pattern.length > PATTERN_MAX) return null;
	return pattern;
}

export function isFilterScope(value: string): value is FilterScope {
	return (FILTER_SCOPES as readonly string[]).includes(value);
}

export function titleMatches(title: string, pattern: string): boolean {
	const needle = normalize(pattern);
	return needle.length > 0 && normalize(title).includes(needle);
}

/** Greift die Regel bei diesem Termin? */
export function filterApplies(filter: CalendarFilter, target: FilterTarget): boolean {
	if (filter.scope === 'private' && filter.memberId !== target.ownerId) return false;
	return titleMatches(target.title, filter.pattern);
}

/** Wem ist der Termin vorbehalten? null = alle dürfen ihn sehen. */
export function privateOwner(target: FilterTarget, filters: CalendarFilter[]): string | null {
	return filters.some((f) => f.scope === 'private' && filterApplies(f, target))
		? target.ownerId
		: null;
}

export function isVisible(
	target: FilterTarget,
	filters: CalendarFilter[],
	viewer: Viewer
): boolean {
	if (viewer.kind === 'kiosk') return !filters.some((f) => filterApplies(f, target));
	const owner = privateOwner(target, filters);
	return owner === null || owner === viewer.memberId;
}

export const KIOSK_VIEWER: Viewer = { kind: 'kiosk' };
export const memberViewer = (memberId: string): Viewer => ({ kind: 'member', memberId });
