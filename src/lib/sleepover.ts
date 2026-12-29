/**
 * Übernachtungsplan (DZ-19): Schlafplätze im Haus und wer wann wo schläft.
 * Eine Nacht gehört zum Anreisetag: Anreise 22.12., Abreise 26.12. = 4 Nächte (22.–25.).
 */
import { addDays, dayNumber } from './chores/schedule.js';

export type Bed = { id: string; name: string; places: number };
export type Stay = {
	id: string;
	guest: string;
	bedId: string | null;
	arrive: string;
	depart: string;
};

export const BED_EXAMPLES = ['Gästezimmer', 'Sofa im Wohnzimmer', 'Luftmatratze bei Leo'];
export const MAX_STAY_NIGHTS = 60;

/** Die Nächte eines Besuchs (Datum des Abends) */
export function nights(stay: Pick<Stay, 'arrive' | 'depart'>): string[] {
	const n = Math.min(MAX_STAY_NIGHTS, dayNumber(stay.depart) - dayNumber(stay.arrive));
	return Array.from({ length: Math.max(0, n) }, (_, i) => addDays(stay.arrive, i));
}

export type Night = {
	date: string;
	beds: { bedId: string; name: string; places: number; guests: string[]; over: boolean }[];
	/** Gäste ohne Schlafplatz in dieser Nacht */
	unplaced: string[];
};

/** Plan je Nacht über alle Besuche – mit Überbelegung und fehlenden Plätzen */
export function nightPlan(beds: readonly Bed[], stays: readonly Stay[], from: string): Night[] {
	const dates = [...new Set(stays.flatMap(nights))].filter((d) => d >= from).sort();
	return dates.map((date) => {
		const here = stays.filter((s) => nights(s).includes(date));
		return {
			date,
			beds: beds.map((b) => {
				const guests = here.filter((s) => s.bedId === b.id).map((s) => s.guest);
				return {
					bedId: b.id,
					name: b.name,
					places: b.places,
					guests,
					over: guests.length > b.places
				};
			}),
			unplaced: here
				.filter((s) => !s.bedId || !beds.some((b) => b.id === s.bedId))
				.map((s) => s.guest)
		};
	});
}

export function plainName(name: string): string {
	return name
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.trim();
}

/** „Wo schläft Oma?“: der nächste oder laufende Besuch, der am besten zum Namen passt */
export function findStay(stays: readonly Stay[], name: string, today: string): Stay | null {
	const ask = plainName(name).split(/\s+/).filter(Boolean);
	let best: Stay | null = null;
	let bestScore = 0;
	for (const s of [...stays].sort((a, b) => a.arrive.localeCompare(b.arrive))) {
		if (s.depart <= today) continue;
		const words = plainName(s.guest).split(/\s+/);
		const score = ask.filter((w) => words.includes(w)).length;
		if (score > bestScore) {
			best = s;
			bestScore = score;
		}
	}
	return best;
}
