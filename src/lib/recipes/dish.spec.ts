import { expect, it } from 'vitest';
import { dishIngredients } from './dish.js';

it('rechnet gespeicherte Zutaten auf andere Portionen um', () => {
	const lines = ['500 g Hackfleisch', '2 Zwiebeln', 'Salz'];
	expect(dishIngredients(lines, 4, 2).map((i) => [i.amount, i.unit, i.name])).toEqual([
		[250, 'g', 'Hackfleisch'],
		[1, null, 'Zwiebeln'],
		[null, null, 'Salz']
	]);
	// Ohne bekannte Portionen bleibt alles, wie es ist
	expect(dishIngredients(lines, null, 8)[0].amount).toBe(500);
});
