/**
 * Rezept von einer Webseite übernehmen (Chefkoch, Lecker, BBC Good Food …). Fast alle
 * Rezeptseiten beschreiben ihr Rezept maschinenlesbar (schema.org/Recipe als JSON-LD) –
 * das lesen wir, nicht das Layout der Seite.
 */
import { parseIngredientLine } from '#lib/recipes/quantity.js';
import type { Recipe } from '#lib/recipes/types.js';
import { fetchPublicText } from '../safe-fetch.js';
import { cleanSteps, RecipeError } from './errors.js';

type Json = Record<string, unknown>;

const ENTITIES: Record<string, string> = {
	amp: '&',
	quot: '"',
	apos: "'",
	lt: '<',
	gt: '>',
	nbsp: ' ',
	auml: 'ä',
	ouml: 'ö',
	uuml: 'ü',
	Auml: 'Ä',
	Ouml: 'Ö',
	Uuml: 'Ü',
	szlig: 'ß',
	frac12: '½',
	frac14: '¼',
	frac34: '¾',
	deg: '°'
};

export function decodeEntities(text: string): string {
	return text
		.replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
		.replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
		.replace(/&([a-z]+\d*);/gi, (m, name: string) => ENTITIES[name] ?? m);
}

function clean(value: unknown): string {
	return typeof value === 'string'
		? decodeEntities(value)
				.replace(/<[^>]+>/g, ' ')
				.replace(/\s+/g, ' ')
				.trim()
		: '';
}

function isRecipe(node: Json) {
	const type = node['@type'];
	return type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'));
}

/** Sucht das Recipe-Objekt in beliebig verschachteltem JSON-LD (@graph, Listen). */
function findRecipe(node: unknown, depth = 0): Json | null {
	if (!node || typeof node !== 'object' || depth > 6) return null;
	if (Array.isArray(node)) {
		for (const item of node) {
			const found = findRecipe(item, depth + 1);
			if (found) return found;
		}
		return null;
	}
	const obj = node as Json;
	if (isRecipe(obj)) return obj;
	return findRecipe(obj['@graph'], depth + 1) ?? findRecipe(obj.mainEntity, depth + 1);
}

/** „4 Portionen“, 4, ["4", "4 servings"] → 4 */
export function parseYield(value: unknown): number {
	const list = Array.isArray(value) ? value : [value];
	for (const v of list) {
		const n = typeof v === 'number' ? v : Number(/\d+/.exec(String(v ?? ''))?.[0]);
		if (Number.isFinite(n) && n > 0 && n <= 100) return Math.round(n);
	}
	return 4;
}

/** ISO-Dauer „PT1H30M“ → 90 */
export function parseDuration(value: unknown): number | null {
	const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(typeof value === 'string' ? value : '');
	if (!m || (!m[1] && !m[2] && !m[3])) return null;
	return Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) || null;
}

function steps(value: unknown, depth = 0): string[] {
	if (depth > 4) return [];
	if (typeof value === 'string') return cleanSteps(decodeEntities(value).replace(/<[^>]+>/g, '\n'));
	if (Array.isArray(value)) return value.flatMap((v) => steps(v, depth + 1));
	if (value && typeof value === 'object') {
		const obj = value as Json;
		if (obj.itemListElement) return steps(obj.itemListElement, depth + 1);
		const text = clean(obj.text) || clean(obj.name);
		return text ? [text] : [];
	}
	return [];
}

/** Rezept aus dem HTML einer Rezeptseite. */
export function recipeFromHtml(html: string, url: string): Recipe {
	let recipe: Json | null = null;
	for (const m of html.matchAll(
		/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
	)) {
		try {
			recipe = findRecipe(JSON.parse(m[1].trim()));
		} catch {
			// kaputtes JSON-LD auf der Seite: nächstes versuchen
		}
		if (recipe) break;
	}
	if (!recipe) {
		throw new RecipeError(
			'Auf dieser Seite wurde kein Rezept gefunden. Bitte die Adresse eines einzelnen Rezepts angeben.'
		);
	}
	const title = clean(recipe.name).slice(0, 120);
	const lines = Array.isArray(recipe.recipeIngredient)
		? recipe.recipeIngredient
		: Array.isArray(recipe.ingredients)
			? recipe.ingredients
			: [];
	const htmlLang = /<html[^>]*\blang=["']?([a-z]{2})/i.exec(html)?.[1]?.toLowerCase();
	const inLanguage = clean(recipe.inLanguage).slice(0, 2).toLowerCase();
	const lang = (inLanguage || htmlLang) === 'en' ? 'en' : 'de';
	const ingredients = lines
		.map(clean)
		.filter(Boolean)
		.slice(0, 40)
		.map((line) => parseIngredientLine(line, lang));
	if (!title || ingredients.length === 0) {
		throw new RecipeError('Das Rezept auf dieser Seite hat keine lesbaren Zutaten.');
	}
	const minutes = parseDuration(recipe.totalTime) ?? parseDuration(recipe.cookTime);
	return {
		source: 'web',
		id: encodeWebId(url),
		title,
		// Fremde Bilder lädt FamHub nicht (Datenschutz, Content-Security-Policy)
		image: null,
		info: [new URL(url).hostname.replace(/^www\./, ''), minutes ? `${minutes} Min.` : null]
			.filter(Boolean)
			.join(' · '),
		servings: parseYield(recipe.recipeYield),
		sourceUrl: url,
		ingredients,
		steps: steps(recipe.recipeInstructions).slice(0, 40),
		minutes,
		lang
	};
}

export function encodeWebId(url: string) {
	return Buffer.from(url, 'utf8').toString('base64url');
}

export function decodeWebId(id: string): string {
	if (!/^[\w-]{8,2000}$/.test(id)) throw new RecipeError('Rezept nicht gefunden.');
	return Buffer.from(id, 'base64url').toString('utf8');
}

export async function getWebRecipe(url: string): Promise<Recipe> {
	const html = await fetchPublicText(url, {
		accept: 'text/html,application/xhtml+xml',
		maxBytes: 3 * 1024 * 1024,
		label: 'Die Rezeptseite'
	});
	return recipeFromHtml(html, url);
}
