import type { Ingredient } from './quantity.js';

export const RECIPE_SOURCES = ['mealdb', 'spoonacular', 'web'] as const;
export type RecipeSource = (typeof RECIPE_SOURCES)[number];

export const SOURCE_LABELS: Record<RecipeSource, string> = {
	mealdb: 'TheMealDB',
	spoonacular: 'Spoonacular',
	web: 'Webseite'
};

export type RecipeSummary = {
	source: RecipeSource;
	id: string;
	title: string;
	image: string | null;
	/** z. B. „Pasta · Italian“ oder „30 Min.“ */
	info: string | null;
};

export type Recipe = RecipeSummary & {
	/** Portionen, für die die Mengen gelten */
	servings: number;
	sourceUrl: string | null;
	ingredients: Ingredient[];
	steps: string[];
	minutes: number | null;
	/** Sprache von Titel und Anleitung */
	lang: 'de' | 'en';
};
