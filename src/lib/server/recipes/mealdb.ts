/**
 * TheMealDB: frei nutzbar ohne Schlüssel, Rezepte auf Englisch.
 * Mengen und Zutaten werden ins Deutsche und Metrische übertragen.
 */
import { MEALDB_API_URL } from '$app/env/private';
import { parseMeasure } from '#lib/recipes/quantity.js';
import { searchWordsToEnglish } from '#lib/recipes/translate.js';
import type { Recipe, RecipeSummary } from '#lib/recipes/types.js';
import { cleanSteps, RecipeError, unreachable } from './errors.js';

/** TheMealDB nennt keine Portionen; die Rezepte sind meist für vier. */
const DEFAULT_SERVINGS = 4;

type Meal = Record<string, string | null | undefined>;

async function get(path: string): Promise<Meal[]> {
	let res: Response;
	try {
		res = await fetch(`${MEALDB_API_URL}${path}`, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(10_000)
		});
	} catch (e) {
		unreachable('TheMealDB', e);
	}
	if (!res.ok) throw new RecipeError(`TheMealDB antwortet mit ${res.status}.`);
	const data = (await res.json().catch(() => ({}))) as { meals?: unknown };
	return Array.isArray(data.meals) ? (data.meals as Meal[]) : [];
}

function image(meal: Meal, size: 'preview' | 'full') {
	const url = meal.strMealThumb;
	if (!url || !/^https:\/\//.test(url)) return null;
	return size === 'preview' ? `${url}/preview` : url;
}

function summary(meal: Meal): RecipeSummary | null {
	const id = meal.idMeal;
	if (!id || !/^\d{1,10}$/.test(id) || !meal.strMeal) return null;
	return {
		source: 'mealdb',
		id,
		title: meal.strMeal.slice(0, 120),
		image: image(meal, 'preview'),
		info: [meal.strCategory, meal.strArea].filter(Boolean).join(' · ') || null
	};
}

/** Englische Suchwörter, die zugleich eine Kategorie von TheMealDB sind */
const CATEGORIES: Record<string, string> = {
	vegetarian: 'Vegetarian',
	vegan: 'Vegan',
	dessert: 'Dessert',
	cake: 'Dessert',
	breakfast: 'Breakfast',
	pasta: 'Pasta',
	seafood: 'Seafood',
	fish: 'Seafood',
	beef: 'Beef',
	chicken: 'Chicken',
	pork: 'Pork',
	lamb: 'Lamb'
};

/** Zutatennamen stehen bei TheMealDB oft in der Mehrzahl („Potatoes“). */
function plural(word: string) {
	if (/(s|ch|sh|x)$/.test(word)) return `${word}es`;
	if (/o$/.test(word)) return `${word}es`;
	return `${word}s`;
}

/**
 * TheMealDB sucht nur im Rezepttitel und kennt nur Englisch. Deshalb:
 * Titel mit dem Suchwort und seiner Übersetzung suchen, zusammengesetzte
 * Wörter in Teilen („Kartoffelsuppe“ → potato + soup), dazu Rezepte mit der
 * Hauptzutat oder Kategorie. Treffer, die zu mehr Wörtern passen, kommen zuerst.
 */
export async function searchMealDb(query: string): Promise<RecipeSummary[]> {
	const words = [
		...new Set(
			searchWordsToEnglish(query)
				.map((w) => w.toLowerCase())
				.filter((w) => w.length >= 2)
		)
	].slice(0, 3);
	const phrase = words.join(' ');
	/** Suche → zu welchem Wort sie gehört (null = ganze Anfrage) */
	const jobs = new Map<string, string | null>();
	jobs.set(`/search.php?s=${encodeURIComponent(query.trim().toLowerCase())}`, null);
	if (phrase) jobs.set(`/search.php?s=${encodeURIComponent(phrase)}`, null);
	if (words.length > 1) {
		for (const w of words) jobs.set(`/search.php?s=${encodeURIComponent(w)}`, w);
	}
	for (const w of words) {
		if (/\s/.test(w)) continue;
		jobs.set(`/filter.php?i=${encodeURIComponent(w)}`, w);
		jobs.set(`/filter.php?i=${encodeURIComponent(plural(w))}`, w);
		if (CATEGORIES[w]) jobs.set(`/filter.php?c=${CATEGORIES[w]}`, w);
	}
	const entries = [...jobs.entries()];
	const settled = await Promise.allSettled(entries.map(([path]) => get(path)));
	// Ist TheMealDB gar nicht erreichbar, den Grund weitergeben
	if (settled.every((r) => r.status === 'rejected')) {
		throw settled[0].reason;
	}

	const found = new Map<string, { summary: RecipeSummary; words: Set<string>; order: number }>();
	settled.forEach((r, i) => {
		if (r.status !== 'fulfilled') return;
		const word = entries[i][1];
		for (const meal of r.value) {
			const s = summary(meal);
			if (!s) continue;
			let entry = found.get(s.id);
			if (!entry) {
				entry = { summary: s, words: new Set(), order: found.size };
				found.set(s.id, entry);
			} else if (!entry.summary.info && s.info) {
				entry.summary = s;
			}
			if (word) entry.words.add(word);
			else for (const w of words) entry.words.add(w);
		}
	});
	const titleWords = [...words, ...query.toLowerCase().split(/\s+/)].filter((w) => w.length >= 3);
	const score = (e: { summary: RecipeSummary; words: Set<string> }) => {
		const title = e.summary.title.toLowerCase();
		const inTitle = titleWords.filter((w) => title.includes(w)).length;
		return e.words.size * 2 + inTitle;
	};
	return [...found.values()]
		.sort((a, b) => score(b) - score(a) || a.order - b.order)
		.slice(0, 24)
		.map((e) => e.summary);
}

export async function getMealDb(id: string): Promise<Recipe> {
	if (!/^\d{1,10}$/.test(id)) throw new RecipeError('Rezept nicht gefunden.');
	const [meal] = await get(`/lookup.php?i=${id}`);
	const base = meal ? summary(meal) : null;
	if (!meal || !base) throw new RecipeError('Rezept nicht gefunden.');
	const ingredients = [];
	for (let i = 1; i <= 20; i++) {
		const name = meal[`strIngredient${i}`]?.trim();
		if (!name) continue;
		ingredients.push(parseMeasure(meal[`strMeasure${i}`] ?? '', name, 'en'));
	}
	const source = meal.strSource?.trim();
	return {
		...base,
		image: image(meal, 'full'),
		servings: DEFAULT_SERVINGS,
		sourceUrl: source && /^https?:\/\//.test(source) ? source : null,
		ingredients,
		steps: cleanSteps(meal.strInstructions ?? ''),
		minutes: null,
		lang: 'en'
	};
}
