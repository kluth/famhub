/**
 * Belastungs-Überblick je Elternteil (DZ-15): Wer trägt in den nächsten Tagen was?
 * Nur für Eltern, sachlich: Zahlen, und bei deutlicher Schieflage ein Vorschlag zum Verteilen.
 */

export type LoadItem = { day: string; kind: 'event' | 'ride' | 'due'; label: string };
export type ParentLoad = { id: string; name: string; items: LoadItem[] };

/** Ab diesem Anteil und dieser Gesamtmenge gilt es als ungleich verteilt */
export const LOAD_SHARE = 0.65;
export const LOAD_MIN_TOTAL = 6;

export type LoadSummary = {
	parents: {
		id: string;
		name: string;
		events: number;
		rides: number;
		dues: number;
		total: number;
		share: number;
	}[];
	total: number;
	/** Wer trägt deutlich mehr? */
	heavy: string | null;
	/** Fahrten, die die/der andere übernehmen könnte (an Tagen mit weniger eigenem) */
	handover: { day: string; label: string; to: string }[];
};

export function loadSummary(rows: readonly ParentLoad[]): LoadSummary {
	const parents = rows.map((r) => {
		const count = (k: LoadItem['kind']) => r.items.filter((i) => i.kind === k).length;
		return {
			id: r.id,
			name: r.name,
			events: count('event'),
			rides: count('ride'),
			dues: count('due'),
			total: r.items.length,
			share: 0
		};
	});
	const total = parents.reduce((n, p) => n + p.total, 0);
	for (const p of parents) p.share = total ? p.total / total : 0;
	const top = [...parents].sort((a, b) => b.total - a.total)[0];
	const heavy =
		parents.length > 1 && top && total >= LOAD_MIN_TOTAL && top.share >= LOAD_SHARE ? top.id : null;
	const handover: LoadSummary['handover'] = [];
	if (heavy) {
		const others = rows.filter((r) => r.id !== heavy);
		const perDay = (r: ParentLoad, day: string) => r.items.filter((i) => i.day === day).length;
		const mine = rows.find((r) => r.id === heavy);
		for (const ride of mine?.items.filter((i) => i.kind === 'ride') ?? []) {
			const free = [...others].sort((a, b) => perDay(a, ride.day) - perDay(b, ride.day))[0];
			if (free && perDay(free, ride.day) < perDay(mine as ParentLoad, ride.day)) {
				handover.push({ day: ride.day, label: ride.label, to: free.name });
			}
			if (handover.length >= 3) break;
		}
	}
	return { parents, total, heavy, handover };
}
