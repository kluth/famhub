/**
 * Zutaten eines gespeicherten Gerichts („500 g Hackfleisch“, eine je Zeile)
 * auf andere Portionen umrechnen. Ohne bekannte Portionen bleibt alles, wie es ist.
 */
import { parseIngredientLine, scaleIngredient, type Ingredient } from './quantity.js';

export function dishIngredients(
	lines: string[],
	servings: number | null,
	portions: number
): Ingredient[] {
	const factor = servings && servings > 0 ? portions / servings : 1;
	return lines.map((line) => scaleIngredient(parseIngredientLine(line, 'de'), factor));
}
