/**
 * Ideen-Glas gegen Langeweile (Einzelidee JJ-19): „Mir ist langweilig“ zieht eine Idee, die
 * zu Wetter, Tageszeit und Alter passt – und nicht dieselbe wie eben.
 */
import { SNOW_CODES, STORM_CODES } from './weather-codes.js';

export type IdeaPlace = 'inside' | 'outside' | 'any';
export type Idea = { id: string; text: string; place: IdeaPlace; minAge: number };

export const IDEA_PLACES: { value: IdeaPlace; label: string }[] = [
	{ value: 'any', label: 'Egal wo' },
	{ value: 'inside', label: 'Drinnen' },
	{ value: 'outside', label: 'Draußen' }
];

/** Grundausstattung – Familien ergänzen eigene Ideen in der App */
export const DEFAULT_IDEAS: readonly Idea[] = [
	{ id: 'd1', text: 'Baut eine Höhle aus Decken und Kissen.', place: 'inside', minAge: 3 },
	{ id: 'd2', text: 'Mal ein Bild für Oma und Opa.', place: 'inside', minAge: 3 },
	{ id: 'd3', text: 'Bau den höchsten Turm aus Bauklötzen oder Lego.', place: 'inside', minAge: 3 },
	{ id: 'd4', text: 'Spielt ein Brettspiel zusammen.', place: 'inside', minAge: 4 },
	{ id: 'd5', text: 'Mach eine Schatzsuche im Garten.', place: 'outside', minAge: 4 },
	{ id: 'd6', text: 'Fahr eine Runde Fahrrad oder Roller.', place: 'outside', minAge: 4 },
	{ id: 'd7', text: 'Sammle fünf verschiedene Blätter oder Steine.', place: 'outside', minAge: 3 },
	{
		id: 'd8',
		text: 'Erfinde eine Geschichte und erzähl sie beim Abendessen.',
		place: 'any',
		minAge: 5
	},
	{ id: 'd9', text: 'Lies zehn Minuten in deinem Lieblingsbuch.', place: 'any', minAge: 6 },
	{ id: 'd10', text: 'Räum dein Regal neu ein – wie in einem Laden.', place: 'inside', minAge: 5 },
	{ id: 'd11', text: 'Bastle etwas aus Klopapierrollen.', place: 'inside', minAge: 4 },
	{ id: 'd12', text: 'Übe einen Zaubertrick und führ ihn vor.', place: 'any', minAge: 7 },
	{ id: 'd13', text: 'Mach ein Hindernis-Parcours und stopp die Zeit.', place: 'any', minAge: 5 },
	{
		id: 'd14',
		text: 'Schreib einen Brief an eine Freundin oder einen Freund.',
		place: 'inside',
		minAge: 7
	}
];

const RAIN_CODES = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82];

/** Ist draußen gerade gut? Nicht bei Regen, Gewitter, starkem Frost, Hitze oder Dunkelheit */
export function outsideOk(
	w: { code: number; temperature: number; isDay: boolean } | null,
	hour: number
): boolean {
	if (hour < 7 || hour >= 19) return false;
	if (!w) return true;
	if (!w.isDay) return false;
	if (RAIN_CODES.includes(w.code) || STORM_CODES.has(w.code)) return false;
	// Schnee ist ein Grund rauszugehen – aber nicht bei Eiseskälte
	if (w.temperature < (SNOW_CODES.has(w.code) ? -8 : -5) || w.temperature > 32) return false;
	return true;
}

export function ageOn(birthday: string | null | undefined, today: string): number | null {
	if (!birthday || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return null;
	let age = Number(today.slice(0, 4)) - Number(birthday.slice(0, 4));
	if (today.slice(5) < birthday.slice(5)) age--;
	return age >= 0 ? age : null;
}

/** Eine Idee ziehen: passend zum Ort und Alter, ohne die zuletzt gezogenen */
export function pickIdea(
	ideas: readonly Idea[],
	opts: { outside: boolean; age: number | null; recent: readonly string[]; random?: () => number }
): Idea | null {
	const fits = ideas.filter(
		(i) => (opts.outside || i.place !== 'outside') && (opts.age === null || opts.age >= i.minAge)
	);
	const fresh = fits.filter((i) => !opts.recent.includes(i.id));
	const pool = fresh.length ? fresh : fits;
	if (!pool.length) return null;
	// Draußen lohnt sich, wenn es geht: doppelte Chance
	const weighted = opts.outside ? [...pool, ...pool.filter((i) => i.place === 'outside')] : pool;
	return weighted[Math.floor((opts.random ?? Math.random)() * weighted.length)] ?? pool[0];
}

export function ideaSay(idea: Idea | null, outside: boolean): string {
	if (!idea)
		return 'Mir fällt gerade nichts ein – frag Mama oder Papa nach einer Idee für das Ideen-Glas.';
	const why = outside && idea.place === 'outside' ? ' Draußen ist es gerade gut.' : '';
	return `Wie wäre es damit: ${idea.text}${why}`;
}
