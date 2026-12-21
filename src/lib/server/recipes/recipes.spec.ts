import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({
	MEALDB_API_URL: 'https://mealdb.test',
	SPOONACULAR_API_URL: 'https://spoon.test',
	ALLOW_PRIVATE_FETCH: false
}));

const { getMealDb, searchMealDb } = await import('./mealdb.js');
const { checkSpoonKey, getSpoonacular, searchSpoonacular } = await import('./spoonacular.js');
const { decodeEntities, decodeWebId, encodeWebId, parseDuration, parseYield, recipeFromHtml } =
	await import('./web.js');
const { RecipeError } = await import('./errors.js');

function fakeFetch(handler: (url: string, init?: RequestInit) => Response | null) {
	const calls: { url: string; init?: RequestInit }[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn((url: string, init?: RequestInit) => {
			calls.push({ url, init });
			const res = handler(url, init);
			return res ? Promise.resolve(res) : Promise.reject(new Error('offline'));
		})
	);
	return calls;
}
afterEach(() => vi.unstubAllGlobals());

const LASAGNE = {
	idMeal: '52844',
	strMeal: 'Lasagne',
	strCategory: 'Pasta',
	strArea: 'Italian',
	strMealThumb: 'https://www.themealdb.com/images/media/meals/wtsvxx1511296896.jpg',
	strInstructions: 'STEP 1\r\nHeat the oil.\r\n\r\nSTEP 2\r\nAdd the mince.',
	strSource: 'https://www.bbcgoodfood.com/recipes/lasagne',
	strIngredient1: 'Olive Oil',
	strMeasure1: '1 tblsp ',
	strIngredient2: 'Minced Beef',
	strMeasure2: '500g',
	strIngredient3: 'Onion',
	strMeasure3: '1 large',
	strIngredient4: '',
	strMeasure4: ' '
};

describe('TheMealDB', () => {
	it('sucht auf Deutsch und Englisch, ohne Doppelte', async () => {
		const calls = fakeFetch((url) =>
			Response.json({ meals: url.includes('chicken') ? [LASAGNE] : [LASAGNE, { idMeal: 'x' }] })
		);
		const results = await searchMealDb('Hähnchen');
		expect(calls.map((c) => c.url)).toEqual([
			'https://mealdb.test/search.php?s=h%C3%A4hnchen',
			'https://mealdb.test/search.php?s=chicken',
			'https://mealdb.test/filter.php?i=chicken',
			'https://mealdb.test/filter.php?i=chickens',
			'https://mealdb.test/filter.php?c=Chicken'
		]);
		expect(results).toEqual([
			{
				source: 'mealdb',
				id: '52844',
				title: 'Lasagne',
				image: `${LASAGNE.strMealThumb}/preview`,
				info: 'Pasta · Italian'
			}
		]);
	});
	it('zerlegt zusammengesetzte Wörter und stellt passende Treffer nach vorn', async () => {
		const meal = (idMeal: string, strMeal: string) => ({ idMeal, strMeal, strMealThumb: null });
		const calls = fakeFetch((url) => {
			if (url.endsWith('s=soup'))
				return Response.json({ meals: [meal('1', 'Fish Soup'), meal('2', 'Potato Soup')] });
			if (url.endsWith('i=potatoes'))
				return Response.json({ meals: [meal('3', 'Mash'), meal('1', 'Fish Soup')] });
			if (url.endsWith('s=potato')) return Response.json({ meals: [meal('2', 'Potato Soup')] });
			return Response.json({ meals: null });
		});
		const results = await searchMealDb('Kartoffelsuppe');
		expect(calls.map((c) => c.url)).toContain('https://mealdb.test/search.php?s=potato%20soup');
		expect(results.map((r) => r.title)).toEqual(['Potato Soup', 'Fish Soup', 'Mash']);
	});
	it('nennt den Grund, wenn TheMealDB nicht erreichbar ist', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		vi.stubGlobal(
			'fetch',
			vi.fn(() =>
				Promise.reject(
					Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } })
				)
			)
		);
		await expect(searchMealDb('Pizza')).rejects.toThrow(
			'TheMealDB ist nicht erreichbar (Adresse nicht auflösbar (DNS), ENOTFOUND).'
		);
	});
	it('kein Treffer: meals = null', async () => {
		fakeFetch(() => Response.json({ meals: null }));
		expect(await searchMealDb('xyz')).toEqual([]);
	});
	it('liest Zutaten deutsch und metrisch, Schritte ohne „STEP“', async () => {
		fakeFetch(() => Response.json({ meals: [LASAGNE] }));
		const r = await getMealDb('52844');
		expect(r.servings).toBe(4);
		expect(r.lang).toBe('en');
		expect(r.sourceUrl).toBe('https://www.bbcgoodfood.com/recipes/lasagne');
		expect(r.ingredients).toEqual([
			{ amount: 1, unit: 'EL', name: 'Olivenöl', note: null },
			{ amount: 500, unit: 'g', name: 'Rinderhack', note: null },
			{ amount: 1, unit: null, name: 'Zwiebel', note: 'large' }
		]);
		expect(r.steps).toEqual(['Heat the oil.', 'Add the mince.']);
	});
	it('Fehler und ungültige IDs', async () => {
		await expect(getMealDb('../x')).rejects.toThrow('Rezept nicht gefunden.');
		fakeFetch(() => Response.json({ meals: null }));
		await expect(getMealDb('1')).rejects.toThrow('Rezept nicht gefunden.');
		fakeFetch(() => new Response('', { status: 500 }));
		await expect(searchMealDb('x')).rejects.toThrow(/500/);
		fakeFetch(() => null);
		await expect(searchMealDb('x')).rejects.toBeInstanceOf(RecipeError);
	});
});

describe('Spoonacular', () => {
	const INFO = {
		id: 716429,
		title: 'Pasta with Garlic',
		image: 'https://img.spoonacular.com/recipes/716429-556x370.jpg',
		servings: 2,
		readyInMinutes: 45,
		sourceUrl: 'https://example.com/pasta',
		extendedIngredients: [
			{
				name: 'butter',
				nameClean: 'butter',
				measures: { metric: { amount: 1, unitShort: 'Tbsp' } }
			},
			{ name: 'garlic', measures: { metric: { amount: 5, unitShort: 'cloves' } } },
			{ name: 'pasta', measures: { metric: { amount: 340.194, unitShort: 'g' } } }
		],
		analyzedInstructions: [{ steps: [{ step: 'Boil pasta.' }, { step: 'Add garlic.' }] }]
	};

	it('schickt den Schlüssel im Header und liest Treffer', async () => {
		const calls = fakeFetch(() => Response.json({ results: [INFO, { title: 'ohne id' }] }));
		const results = await searchSpoonacular('k123', 'Nudeln');
		expect(calls[0]?.url).toBe(
			'https://spoon.test/recipes/complexSearch?query=pasta&number=12&addRecipeInformation=true'
		);
		expect(new Headers(calls[0]?.init?.headers).get('x-api-key')).toBe('k123');
		expect(results).toEqual([
			{
				source: 'spoonacular',
				id: '716429',
				title: 'Pasta with Garlic',
				image: INFO.image,
				info: '45 Min.'
			}
		]);
	});
	it('liest ein Rezept mit metrischen Mengen', async () => {
		fakeFetch(() => Response.json(INFO));
		const r = await getSpoonacular('k', '716429');
		expect(r.servings).toBe(2);
		expect(r.ingredients).toEqual([
			{ amount: 1, unit: 'EL', name: 'Butter', note: null },
			{ amount: 5, unit: 'Zehe', name: 'Knoblauch', note: null },
			{ amount: 340.194, unit: 'g', name: 'Nudeln', note: null }
		]);
		expect(r.steps).toEqual(['Boil pasta.', 'Add garlic.']);
	});
	it('meldet Schlüssel- und Limitfehler verständlich', async () => {
		fakeFetch(() => new Response('', { status: 401 }));
		await expect(checkSpoonKey('bad')).rejects.toThrow(/lehnt den API-Schlüssel ab/);
		fakeFetch(() => new Response('', { status: 402 }));
		await expect(checkSpoonKey('k')).rejects.toThrow(/Tageslimit/);
		await expect(getSpoonacular('k', 'abc')).rejects.toThrow('Rezept nicht gefunden.');
	});
});

describe('Rezept von einer Webseite', () => {
	const ld = (recipe: unknown) =>
		`<html lang="de"><head><script type="application/ld+json">${JSON.stringify(recipe)}</script></head></html>`;
	const CHILI = {
		'@type': 'Recipe',
		name: 'Chili con Carne',
		recipeYield: '4 Portionen',
		totalTime: 'PT1H15M',
		recipeIngredient: [
			'500 g Hackfleisch',
			'2 Zwiebel(n)',
			'1 Dose Kidneybohnen',
			'Salz &amp; Pfeffer'
		],
		recipeInstructions: [
			{ '@type': 'HowToStep', text: 'Zwiebeln würfeln.' },
			{ '@type': 'HowToSection', itemListElement: [{ '@type': 'HowToStep', text: 'Anbraten.' }] }
		]
	};

	it('liest schema.org/Recipe, auch in @graph', () => {
		const r = recipeFromHtml(
			ld({ '@graph': [{ '@type': 'WebPage' }, CHILI] }),
			'https://www.chefkoch.de/rezepte/1/chili.html'
		);
		expect(r).toMatchObject({
			source: 'web',
			title: 'Chili con Carne',
			servings: 4,
			minutes: 75,
			lang: 'de',
			info: 'chefkoch.de · 75 Min.',
			image: null,
			steps: ['Zwiebeln würfeln.', 'Anbraten.']
		});
		expect(r.ingredients.map((i) => i.name)).toEqual([
			'Hackfleisch',
			'Zwiebeln',
			'Kidneybohnen',
			'Salz & Pfeffer'
		]);
		expect(decodeWebId(r.id)).toBe('https://www.chefkoch.de/rezepte/1/chili.html');
	});
	it('englische Seiten werden übersetzt', () => {
		const r = recipeFromHtml(
			ld({ ...CHILI, inLanguage: 'en-GB', recipeIngredient: ['1 lb ground beef'] }),
			'https://example.com/chili'
		);
		expect(r.lang).toBe('en');
		expect(r.ingredients[0]).toMatchObject({ unit: 'g', name: 'Rinderhack' });
	});
	it('ohne Rezept oder Zutaten: verständlicher Fehler', () => {
		expect(() => recipeFromHtml('<html></html>', 'https://x.de/')).toThrow(/kein Rezept gefunden/);
		expect(() =>
			recipeFromHtml(
				'<script type="application/ld+json">{kaputt</script>' +
					ld({ ...CHILI, recipeIngredient: [] }),
				'https://x.de/'
			)
		).toThrow(/keine lesbaren Zutaten/);
	});
	it('Hilfsfunktionen', () => {
		expect(parseYield(6)).toBe(6);
		expect(parseYield(['2', '2 servings'])).toBe(2);
		expect(parseYield('ein Blech')).toBe(4);
		expect(parseDuration('PT45M')).toBe(45);
		expect(parseDuration('P0DT2H')).toBe(120);
		expect(parseDuration('')).toBeNull();
		expect(decodeEntities('K&auml;se &amp; Brot &#8211; &#x00BD; &frac12;')).toBe(
			'Käse & Brot – ½ ½'
		);
		expect(decodeWebId(encodeWebId('https://a.de/ü'))).toBe('https://a.de/ü');
		expect(() => decodeWebId('../../x')).toThrow();
	});
});
