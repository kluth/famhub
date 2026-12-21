/**
 * TheMealDB: frei nutzbar ohne Schlüssel, Rezepte auf Englisch.
 * Mengen und Zutaten werden ins Deutsche und Metrische übertragen.
 */
import { MEALDB_API_URL } from '$app/env/private';
import { parseMeasure } from '#lib/recipes/quantity.js';
import { searchTermToEnglish } from '#lib/recipes/translate.js';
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

export async function searchMealDb(query: string): Promise<RecipeSummary[]> {
	const terms = [...new Set([query.trim(), searchTermToEnglish(query)])];
	const lists = await Promise.all(terms.map((t) => get(`/search.php?s=${encodeURIComponent(t)}`)));
	const seen = new Set<string>();
	const out: RecipeSummary[] = [];
	for (const meal of lists.flat()) {
		const s = summary(meal);
		if (!s || seen.has(s.id)) continue;
		seen.add(s.id);
		out.push(s);
	}
	return out.slice(0, 20);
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
