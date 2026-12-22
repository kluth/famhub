/**
 * Nachkauf-Vorschläge: Aus den Kauftagen eines Artikels lernt FamHub den üblichen Abstand
 * („Milch alle 4 Tage“) und schlägt ihn vor, sobald er wieder fällig ist.
 */

const DAY = 86_400_000;

/** Ab so vielen Kauftagen (also zwei Abständen) gibt es einen Rhythmus */
export const RESTOCK_MIN_PURCHASES = 3;
/** Fällig ab diesem Anteil des üblichen Abstands */
export const RESTOCK_DUE_RATIO = 0.9;
/** Viel länger nicht gekauft: offenbar nicht mehr gebraucht – nicht mehr vorschlagen */
export const RESTOCK_STALE_RATIO = 4;
/** Höchstens so viele Vorschläge auf einmal */
export const RESTOCK_LIMIT = 6;

export type PurchaseHistory = { key: string; name: string; boughtAt: Date[] };

export type RestockSuggestion = {
	key: string;
	name: string;
	/** Üblicher Abstand in Tagen (Median) */
	everyDays: number;
	/** Tage seit dem letzten Kauf */
	sinceDays: number;
};

/** Ganze Kalendertage zwischen zwei Zeitpunkten in der Zeitzone, ab der Tagesgrenze gezählt */
function dayIndex(date: Date, offsetMs: number): number {
	return Math.floor((date.getTime() + offsetMs) / DAY);
}

export function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Was ist wieder fällig? Mehrere Käufe am selben Tag zählen einmal. Artikel, die offen auf
 * der Liste stehen oder zurückgestellt sind, fallen weg. Die überfälligsten zuerst.
 */
export function restockDue(
	history: PurchaseHistory[],
	opts: {
		now: Date;
		/** Abstand der Ortszeit zu UTC in ms (für die Tagesgrenze) */
		offsetMs?: number;
		skip?: Set<string>;
		limit?: number;
	}
): RestockSuggestion[] {
	const offset = opts.offsetMs ?? 0;
	const today = dayIndex(opts.now, offset);
	const out: (RestockSuggestion & { ratio: number })[] = [];
	for (const h of history) {
		if (opts.skip?.has(h.key)) continue;
		const days = [...new Set(h.boughtAt.map((d) => dayIndex(d, offset)))].sort((a, b) => a - b);
		if (days.length < RESTOCK_MIN_PURCHASES) continue;
		const gaps = days.slice(1).map((d, i) => d - days[i]);
		const everyDays = Math.max(1, Math.round(median(gaps)));
		const sinceDays = today - days[days.length - 1];
		const ratio = sinceDays / everyDays;
		if (ratio < RESTOCK_DUE_RATIO || ratio > RESTOCK_STALE_RATIO) continue;
		out.push({ key: h.key, name: h.name, everyDays, sinceDays, ratio });
	}
	return out
		.sort((a, b) => b.ratio - a.ratio || a.name.localeCompare(b.name, 'de'))
		.slice(0, opts.limit ?? RESTOCK_LIMIT)
		.map(({ key, name, everyDays, sinceDays }) => ({ key, name, everyDays, sinceDays }));
}

/** „alle 4 Tage“, „jede Woche“, „alle 2 Wochen“ */
export function rhythmText(everyDays: number): string {
	if (everyDays === 1) return 'jeden Tag';
	if (everyDays === 7) return 'jede Woche';
	if (everyDays % 7 === 0 && everyDays <= 56) return `alle ${everyDays / 7} Wochen`;
	return `alle ${everyDays} Tage`;
}
