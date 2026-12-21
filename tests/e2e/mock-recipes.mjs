// Nachgebaute Rezeptquellen für E2E-Tests: TheMealDB, Spoonacular und eine Rezeptseite
// mit schema.org/Recipe (wie Chefkoch).

export const SPOON_KEY = 'spoon_test_key_1234';

const LASAGNE = {
	idMeal: '52844',
	strMeal: 'Lasagne',
	strCategory: 'Pasta',
	strArea: 'Italian',
	strMealThumb: 'https://www.themealdb.com/images/media/meals/wtsvxx1511296896.jpg',
	strInstructions: 'STEP 1\r\nHeat the oil and fry the onion.\r\nSTEP 2\r\nAdd the mince.',
	strSource: 'https://www.bbcgoodfood.com/recipes/lasagne',
	strIngredient1: 'Olive Oil',
	strMeasure1: '1 tblsp',
	strIngredient2: 'Minced Beef',
	strMeasure2: '500g',
	strIngredient3: 'Onion',
	strMeasure3: '1',
	strIngredient4: 'Lasagne Sheets',
	strMeasure4: '250g',
	strIngredient5: 'Salt',
	strMeasure5: 'Pinch',
	strIngredient6: '',
	strMeasure6: ''
};

const PASTA = {
	id: 716429,
	title: 'Pasta with Garlic',
	image: 'https://img.spoonacular.com/recipes/716429-556x370.jpg',
	servings: 2,
	readyInMinutes: 45,
	sourceUrl: 'https://example.com/pasta',
	extendedIngredients: [
		{ name: 'pasta', measures: { metric: { amount: 200, unitShort: 'g' } } },
		{ name: 'garlic', measures: { metric: { amount: 2, unitShort: 'cloves' } } }
	],
	analyzedInstructions: [{ steps: [{ step: 'Boil the pasta.' }] }]
};

const CHILI = {
	'@context': 'https://schema.org',
	'@type': 'Recipe',
	name: 'Chili con Carne',
	recipeYield: '4 Portionen',
	totalTime: 'PT1H',
	recipeIngredient: [
		'500 g Hackfleisch',
		'2 Zwiebel(n)',
		'1 Dose Kidneybohnen',
		'2 EL Tomatenmark',
		'Salz'
	],
	recipeInstructions: [
		{ '@type': 'HowToStep', text: 'Zwiebeln würfeln und mit dem Hack anbraten.' },
		{ '@type': 'HowToStep', text: 'Bohnen dazu, 30 Minuten köcheln.' }
	]
};

/**
 * @param {URL} url
 * @param {import('node:http').IncomingMessage} req
 * @param {(status: number, body?: unknown) => void} send
 * @param {import('node:http').ServerResponse} res
 */
export function handleRecipes(url, req, send, res) {
	const p = url.pathname;
	if (p === '/mealdb/search.php') {
		const q = (url.searchParams.get('s') ?? '').toLowerCase();
		send(200, { meals: q.includes('lasag') ? [LASAGNE] : null });
		return true;
	}
	if (p === '/mealdb/lookup.php') {
		send(200, { meals: url.searchParams.get('i') === LASAGNE.idMeal ? [LASAGNE] : null });
		return true;
	}
	if (p.startsWith('/spoon/')) {
		if (req.headers['x-api-key'] !== SPOON_KEY) {
			send(401, { status: 'failure', message: 'You are not authorized.' });
			return true;
		}
		if (p === '/spoon/recipes/complexSearch') {
			send(200, { results: [PASTA], totalResults: 1 });
			return true;
		}
		if (p === `/spoon/recipes/${PASTA.id}/information`) {
			send(200, PASTA);
			return true;
		}
		send(404, { status: 'failure' });
		return true;
	}
	if (p === '/rezepte/chili.html' || p === '/rezepte/kein-rezept.html') {
		const ld =
			p === '/rezepte/chili.html'
				? `<script type="application/ld+json">${JSON.stringify(CHILI)}</script>`
				: '';
		res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
		res.end(
			`<!doctype html><html lang="de"><head><title>Rezept</title>${ld}</head><body>…</body></html>`
		);
		return true;
	}
	return false;
}
