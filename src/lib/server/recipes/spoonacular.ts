/**
 * Spoonacular: große Rezeptsammlung (englisch), braucht einen eigenen API-Schlüssel
 * (kostenlos mit Tageslimit). Mengen kommen schon metrisch.
 */
import { SPOONACULAR_API_URL } from '$app/env/private';
import { parseMeasure } from '#lib/recipes/quantity.js';
import { searchTermToEnglish } from '#lib/recipes/translate.js';
import type { Recipe, RecipeSummary } from '#lib/recipes/types.js';
import { cleanSteps, RecipeError, unreachable } from './errors.js';

type Json = Record<string, unknown>;

async function get(key: string, path: string): Promise<Json> {
	let res: Response;
	try {
		res = await fetch(`${SPOONACULAR_API_URL}${path}`, {
			headers: { 'x-api-key': key, accept: 'application/json' },
			signal: AbortSignal.timeout(10_000)
		});
	} catch (e) {
		unreachable('Spoonacular', e);
	}
	if (res.status === 401 || res.status === 403) {
		throw new RecipeError('Spoonacular lehnt den API-Schlüssel ab.');
	}
	if (res.status === 402) {
		throw new RecipeError('Das Tageslimit von Spoonacular ist erreicht. Morgen geht es weiter.');
	}
	if (res.status === 404) throw new RecipeError('Rezept nicht gefunden.');
	if (!res.ok) throw new RecipeError(`Spoonacular antwortet mit ${res.status}.`);
	return ((await res.json().catch(() => ({}))) ?? {}) as Json;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function image(v: unknown) {
	const url = str(v);
	return /^https:\/\//.test(url) ? url : null;
}

function summary(r: Json): RecipeSummary | null {
	const id = num(r.id);
	const title = str(r.title);
	if (id === null || !title) return null;
	const minutes = num(r.readyInMinutes);
	return {
		source: 'spoonacular',
		id: String(Math.trunc(id)),
		title: title.slice(0, 120),
		image: image(r.image),
		info: minutes ? `${minutes} Min.` : null
	};
}

/** Prüft den Schlüssel mit einer kleinen Suche. */
export async function checkSpoonKey(key: string) {
	await get(key, '/recipes/complexSearch?query=pasta&number=1');
}

export async function searchSpoonacular(key: string, query: string): Promise<RecipeSummary[]> {
	const q = encodeURIComponent(searchTermToEnglish(query));
	const data = await get(
		key,
		`/recipes/complexSearch?query=${q}&number=12&addRecipeInformation=true`
	);
	const results = Array.isArray(data.results) ? (data.results as Json[]) : [];
	return results.map(summary).filter((s): s is RecipeSummary => s !== null);
}

export async function getSpoonacular(key: string, id: string): Promise<Recipe> {
	if (!/^\d{1,10}$/.test(id)) throw new RecipeError('Rezept nicht gefunden.');
	const r = await get(key, `/recipes/${id}/information?includeNutrition=false`);
	const base = summary(r);
	if (!base) throw new RecipeError('Rezept nicht gefunden.');
	const ingredients = (
		Array.isArray(r.extendedIngredients) ? (r.extendedIngredients as Json[]) : []
	)
		.slice(0, 40)
		.map((ing) => {
			const metric = ((ing.measures as Json | undefined)?.metric ?? {}) as Json;
			const amount = num(metric.amount) ?? num(ing.amount);
			const unit = str(metric.unitShort) || str(ing.unit);
			const name = str(ing.nameClean) || str(ing.name) || str(ing.original);
			return parseMeasure(amount === null ? unit : `${amount} ${unit}`, name, 'en');
		});
	const analyzed = Array.isArray(r.analyzedInstructions) ? (r.analyzedInstructions as Json[]) : [];
	const steps = analyzed
		.flatMap((block) => (Array.isArray(block.steps) ? (block.steps as Json[]) : []))
		.map((s) => str(s.step).trim())
		.filter(Boolean);
	const sourceUrl = str(r.sourceUrl);
	const servings = num(r.servings);
	return {
		...base,
		servings: servings && servings > 0 ? Math.min(Math.round(servings), 50) : 4,
		sourceUrl: /^https?:\/\//.test(sourceUrl) ? sourceUrl : null,
		ingredients,
		steps: steps.length
			? steps.slice(0, 40)
			: cleanSteps(str(r.instructions).replace(/<[^>]+>/g, '\n')),
		minutes: num(r.readyInMinutes),
		lang: 'en'
	};
}
