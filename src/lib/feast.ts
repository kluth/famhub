/**
 * Festmenü (Einzelideen DZ-09, DZ-10): Gänge mit Allergen-Prüfung gegen alle Esser und ein
 * Garplan rückwärts ab der Servierzeit – mit Ofenbelegung und Vorbereitung an Vortagen.
 */
import { ALLERGENS, allergyHits, type AllergyPerson } from './picnic-basket.js';

export const COURSE_NAMES = [
	'Vorspeise',
	'Suppe',
	'Hauptgang',
	'Beilage',
	'Dessert',
	'Kaffee & Kuchen',
	'Brunch',
	'Snack'
] as const;
export const ALLERGEN_NAMES = Object.keys(ALLERGENS);

export type Course = {
	id: string;
	course: string;
	dish: string;
	/** Von Hand angegebene Allergene (zusätzlich zu dem, was der Name verrät) */
	contains: string[];
	/** Servieren um HH:MM (leer: kein Garplan) */
	readyAt: string | null;
	/** Gesamtzeit bis servierfertig, auch über Tage (Marinieren: 1440) */
	cookMinutes: number | null;
	/** Davon im Ofen (am Ende) */
	ovenMinutes: number | null;
	ovenTemp: number | null;
};

/** Allergene eines Gerichts: aus dem Namen erkannt plus von Hand */
export function courseAllergens(c: Pick<Course, 'dish' | 'contains'>): string[] {
	const found = allergyHits(c.dish, ALLERGEN_NAMES);
	return ALLERGEN_NAMES.filter((a) => found.includes(a) || c.contains.includes(a));
}

/** „Lina: Nüsse“ – wer von den Essern das Gericht nicht verträgt */
export function courseWarnings(allergens: readonly string[], people: readonly AllergyPerson[]) {
	return people.flatMap((p) => {
		const hits = p.allergens.filter((a) => allergens.includes(a));
		return hits.length ? [`${p.name}: ${hits.join(', ')}`] : [];
	});
}

function toMin(hhmm: string): number {
	const [h, m] = hhmm.split(':').map(Number);
	return h * 60 + m;
}

/** Minuten ab Mitternacht des Festtags (auch negativ) als „Vortag 18:00“ / „17:30“ */
export function clockLabel(min: number): string {
	const day = Math.floor(min / 1440);
	const rest = min - day * 1440;
	const t = `${String(Math.floor(rest / 60)).padStart(2, '0')}:${String(rest % 60).padStart(2, '0')}`;
	if (day === 0) return t;
	if (day === -1) return `Vortag ${t}`;
	if (day < -1) return `${-day} Tage vorher ${t}`;
	return `+${day} ${t}`;
}

export type PlanStep = { at: number; label: string; text: string };
export type OvenClash = { a: string; b: string; from: string; to: string };

/**
 * Garplan rückwärts: Beginn je Gang, Ofen an/aus, Überschneidungen im Ofen bei
 * verschiedener Temperatur (gleiche Temperatur teilt sich den Ofen).
 */
export function cookPlan(courses: readonly Course[]): { steps: PlanStep[]; clashes: OvenClash[] } {
	const steps: PlanStep[] = [];
	const oven: { name: string; from: number; to: number; temp: number | null }[] = [];
	for (const c of courses) {
		if (!c.readyAt || !/^\d{2}:\d{2}$/.test(c.readyAt)) continue;
		const ready = toMin(c.readyAt);
		const name = c.dish || c.course;
		const cook = Math.max(0, c.cookMinutes ?? 0);
		const ovenMin = Math.min(Math.max(0, c.ovenMinutes ?? 0), cook || Infinity);
		if (cook > 0 && cook !== ovenMin) {
			steps.push({ at: ready - cook, label: '', text: `${name} anfangen` });
		}
		if (ovenMin > 0) {
			const from = ready - ovenMin;
			const temp = c.ovenTemp ? ` bei ${c.ovenTemp}°` : '';
			steps.push({ at: from, label: '', text: `${name} in den Ofen${temp}` });
			oven.push({ name, from, to: ready, temp: c.ovenTemp });
		}
		steps.push({ at: ready, label: '', text: `${name} servieren` });
	}
	steps.sort((a, b) => a.at - b.at || a.text.localeCompare(b.text));
	const clashes: OvenClash[] = [];
	for (let i = 0; i < oven.length; i++) {
		for (let j = i + 1; j < oven.length; j++) {
			const a = oven[i];
			const b = oven[j];
			const from = Math.max(a.from, b.from);
			const to = Math.min(a.to, b.to);
			if (from < to && a.temp !== b.temp) {
				clashes.push({ a: a.name, b: b.name, from: clockLabel(from), to: clockLabel(to) });
			}
		}
	}
	return { steps: steps.map((s) => ({ ...s, label: clockLabel(s.at) })), clashes };
}
