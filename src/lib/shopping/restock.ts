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
	/** Saisonartikel zum Saisonstart (JA-20): „wieder Saison“ statt Rhythmus */
	season?: string;
};

/**
 * Saisonartikel (JA-20): außerhalb der Monate kein Nachkauf-Vorschlag; zu Saisonbeginn
 * erinnert FamHub einmal an das, was letztes Jahr gekauft wurde.
 */
export const SEASONS: { label: string; months: number[]; words: string[] }[] = [
	{
		label: 'Sommer',
		months: [4, 5, 6, 7, 8, 9],
		words: [
			'sonnencreme',
			'sonnenmilch',
			'sonnenspray',
			'sonnenschutz',
			'aftersun',
			'after sun',
			'mueckenspray',
			'mueckenschutz',
			'autan',
			'grillkohle',
			'grillanzuender',
			'grillwuerstchen',
			'grillkaese',
			'wassereis',
			'planschbecken'
		]
	},
	{
		label: 'Advent',
		months: [9, 10, 11, 12],
		words: [
			'lebkuchen',
			'spekulatius',
			'dominosteine',
			'stollen',
			'printen',
			'marzipankartoffeln',
			'gluehwein',
			'kinderpunsch',
			'zimtsterne',
			'adventskalender',
			'teelichter'
		]
	},
	{
		label: 'Winter',
		months: [11, 12, 1, 2, 3],
		words: ['streusalz', 'enteiser', 'scheibenenteiser', 'frostschutz', 'handwaermer']
	},
	{
		label: 'Ostern',
		months: [2, 3, 4],
		words: ['ostereier', 'eierfarbe', 'osterhase', 'schokohase', 'schokoeier']
	}
];

function fold(name: string): string {
	return name
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss');
}

/** Monate, in denen es den Artikel gibt (oder null: das ganze Jahr) */
export function seasonOf(name: string): { label: string; months: number[] } | null {
	const n = fold(name);
	return SEASONS.find((x) => x.words.some((w) => n.includes(w))) ?? null;
}

/** Saisonstart: so lange nach dem letzten Kauf gilt es als „letzte Saison“ */
export const SEASON_GAP_DAYS = 120;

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
	const month = new Date(opts.now.getTime() + offset).getUTCMonth() + 1;
	for (const h of history) {
		if (opts.skip?.has(h.key)) continue;
		const days = [...new Set(h.boughtAt.map((d) => dayIndex(d, offset)))].sort((a, b) => a - b);
		const season = seasonOf(h.name);
		if (season && !season.months.includes(month)) continue;
		if (season && days.length && today - days[days.length - 1] >= SEASON_GAP_DAYS) {
			// Letzte Saison gekauft, jetzt ist wieder Saison: einmal erinnern (× stellt bis Saisonende zurück)
			out.push({
				key: h.key,
				name: h.name,
				everyDays: 0,
				sinceDays: today - days[days.length - 1],
				season: `wieder ${season.label}-Saison`,
				ratio: 1.5
			});
			continue;
		}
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
		.map(({ key, name, everyDays, sinceDays, season }) =>
			season ? { key, name, everyDays, sinceDays, season } : { key, name, everyDays, sinceDays }
		);
}

/** „alle 4 Tage“, „jede Woche“, „alle 2 Wochen“ */
export function rhythmText(everyDays: number): string {
	if (everyDays <= 0) return 'zur Saison';
	if (everyDays === 1) return 'jeden Tag';
	if (everyDays === 7) return 'jede Woche';
	if (everyDays % 7 === 0 && everyDays <= 56) return `alle ${everyDays / 7} Wochen`;
	return `alle ${everyDays} Tage`;
}
