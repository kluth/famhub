/**
 * Steuer-Mappe (FM-17): je Steuerjahr sammeln, was für die Erklärung gebraucht wird, mit
 * „fehlt noch“ und der Abgabefrist 31. Juli des Folgejahres (ohne Steuerberater).
 */
export const TAX_CATEGORIES = [
	{ key: 'wage', label: 'Lohnsteuerbescheinigung', hint: 'Vom Arbeitgeber, je Elternteil' },
	{ key: 'childcare', label: 'Kinderbetreuung', hint: 'Kita-Rechnung, Babysitter-Quittungen' },
	{ key: 'insurance', label: 'Versicherungen', hint: 'Haftpflicht, Unfall, Berufsunfähigkeit' },
	{ key: 'pension', label: 'Altersvorsorge', hint: 'Riester, Rürup, bAV' },
	{ key: 'household', label: 'Haushaltsnahe Dienste', hint: 'Handwerker, Putzhilfe, Gartenpflege' },
	{ key: 'health', label: 'Krankheitskosten', hint: 'Zuzahlungen, Brille, Zahnarzt' },
	{ key: 'donations', label: 'Spenden', hint: 'Zuwendungsbestätigungen' },
	{ key: 'work', label: 'Werbungskosten', hint: 'Arbeitsmittel, Fortbildung, Fahrten' },
	{ key: 'other', label: 'Sonstiges', hint: 'Alles, was sonst noch dazugehört' }
] as const;
export type TaxCategory = (typeof TAX_CATEGORIES)[number]['key'];

export function isTaxCategory(v: string): v is TaxCategory {
	return TAX_CATEGORIES.some((c) => c.key === v);
}

/** Welches Steuerjahr ist gerade dran? Bis Ende Juli das Vorjahr, danach das laufende. */
export function taxYear(today: string): number {
	const y = Number(today.slice(0, 4));
	return Number(today.slice(5, 7)) <= 7 ? y - 1 : y;
}

/** Abgabefrist ohne Steuerberater */
export function taxDeadline(year: number): string {
	return `${year + 1}-07-31`;
}

/** Was fehlt noch? Kategorien ohne Beleg, nicht als „brauchen wir nicht“ markiert, ohne Auto-Wert. */
export function missing(
	docs: readonly { category: string }[],
	skipped: readonly string[],
	auto: Partial<Record<TaxCategory, number>> = {}
): TaxCategory[] {
	return TAX_CATEGORIES.map((c) => c.key).filter(
		(k) => k !== 'other' && !skipped.includes(k) && !docs.some((d) => d.category === k) && !auto[k]
	);
}
