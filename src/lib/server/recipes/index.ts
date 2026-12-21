/** Rezeptsuche über alle Quellen und Abruf einzelner Rezepte (kurz zwischengespeichert). */
import type { Family } from '../db/schema.js';
import { decryptToken } from '../google/crypto.js';
import type { Recipe, RecipeSource, RecipeSummary } from '#lib/recipes/types.js';
import { RecipeError } from './errors.js';
import { getMealDb, searchMealDb } from './mealdb.js';
import { getSpoonacular, searchSpoonacular } from './spoonacular.js';
import { decodeWebId, getWebRecipe } from './web.js';

export { RecipeError } from './errors.js';

type KeyFamily = Pick<Family, 'id' | 'recipeSpoonKey'>;

export async function spoonKey(family: KeyFamily): Promise<string | null> {
	if (!family.recipeSpoonKey) return null;
	try {
		return await decryptToken(family.recipeSpoonKey);
	} catch {
		return null;
	}
}

/** Sucht in allen eingerichteten Quellen; fällt eine aus, kommen die anderen trotzdem. */
export async function searchRecipes(family: KeyFamily, query: string) {
	const key = await spoonKey(family);
	const jobs: [string, Promise<RecipeSummary[]>][] = [['TheMealDB', searchMealDb(query)]];
	if (key) jobs.unshift(['Spoonacular', searchSpoonacular(key, query)]);
	const settled = await Promise.allSettled(jobs.map(([, job]) => job));
	const results: RecipeSummary[] = [];
	const errors: string[] = [];
	settled.forEach((r, i) => {
		if (r.status === 'fulfilled') results.push(...r.value);
		else if (r.reason instanceof RecipeError) errors.push(r.reason.message);
		else {
			console.warn(`[rezepte] ${jobs[i][0]}: Suche fehlgeschlagen`, r.reason);
			errors.push(`${jobs[i][0]}: Suche fehlgeschlagen.`);
		}
	});
	return { results, errors };
}

const cache = new Map<string, { at: number; recipe: Recipe }>();
const CACHE_MS = 30 * 60_000;
const CACHE_ENTRIES = 100;

export async function getRecipe(
	family: KeyFamily,
	source: RecipeSource,
	id: string
): Promise<Recipe> {
	const cacheKey = `${family.id}:${source}:${id}`;
	const hit = cache.get(cacheKey);
	if (hit && Date.now() - hit.at < CACHE_MS) return hit.recipe;
	let recipe: Recipe;
	if (source === 'mealdb') recipe = await getMealDb(id);
	else if (source === 'spoonacular') {
		const key = await spoonKey(family);
		if (!key) throw new RecipeError('Für Spoonacular ist kein API-Schlüssel eingerichtet.');
		recipe = await getSpoonacular(key, id);
	} else recipe = await getWebRecipe(decodeWebId(id));
	cache.set(cacheKey, { at: Date.now(), recipe });
	if (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value as string);
	return recipe;
}
