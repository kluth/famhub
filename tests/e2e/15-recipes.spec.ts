import { expect, test, type Page } from '@playwright/test';
import { MOCK_URL, TABLET, addChild, createFamily, newPage, pairTablet } from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.rezepte@example.test',
	password: 'kochen-macht-spass-1',
	family: 'Familie Kochlöffel'
};
const SPOON_KEY = 'spoon_test_key_1234';

let parent: Page;

async function shoppingItem(name: string) {
	await parent.goto('/app/shopping');
	return parent.getByTestId('item').filter({ hasText: name });
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, MAMA);
	// Zwei Mitglieder → zwei Portionen als Vorschlag
	await addChild(parent, 'Ole');
});

test('Rezept suchen, auf Portionen umrechnen, einplanen und einkaufen', async () => {
	await parent.goto('/app/meals');
	await parent.getByTestId('recipes-link').click();
	await expect(parent).toHaveURL(/\/app\/meals\/rezepte$/);

	await parent.getByLabel('Rezept suchen').fill('Lasagne');
	await parent.getByRole('button', { name: 'Suchen' }).click();
	const result = parent.getByTestId('recipe-result').filter({ hasText: 'Lasagne' });
	await expect(result).toContainText('TheMealDB');
	await result.click();

	await expect(parent.getByRole('heading', { name: 'Lasagne' })).toBeVisible();
	await expect(parent.getByTestId('recipe-portions')).toHaveValue('2');
	// Original für 4 → halbe Mengen, deutsch und metrisch
	const rows = parent.getByTestId('recipe-ingredient');
	await expect(rows.filter({ hasText: 'Rinderhack' })).toContainText('250 g');
	await expect(rows.filter({ hasText: 'Lasagneplatten' })).toContainText('125 g');
	await expect(rows.filter({ hasText: 'Olivenöl' })).toContainText('½ EL');
	// Was man im Haus hat, ist nicht angehakt
	await expect(rows.filter({ hasText: 'Salz' }).getByRole('checkbox')).not.toBeChecked();
	await expect(rows.filter({ hasText: 'Olivenöl' }).getByRole('checkbox')).not.toBeChecked();
	await expect(rows.filter({ hasText: 'Rinderhack' }).getByRole('checkbox')).toBeChecked();

	// Portionen ändern rechnet sofort um
	await parent.getByRole('button', { name: 'Eine Portion mehr' }).click();
	await parent.getByRole('button', { name: 'Eine Portion mehr' }).click();
	await expect(parent.getByRole('heading', { name: 'Zutaten für 4 Portionen' })).toBeVisible();
	await expect(rows.filter({ hasText: 'Rinderhack' })).toContainText('500 g');
	await parent.getByRole('button', { name: 'Eine Portion weniger' }).click();
	await expect(rows.filter({ hasText: 'Rinderhack' })).toContainText('375 g');

	await parent.getByLabel('Name im Essensplan').fill('Lasagne al forno');
	await parent.getByLabel('In den Essensplan eintragen').check();
	await parent.getByLabel('Mahlzeit').selectOption('dinner');
	await parent.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(parent.getByTestId('recipe-saved')).toContainText(
		'Lasagne al forno: im Rezeptbuch gespeichert, eingeplant, 3 Zutaten auf der Einkaufsliste.'
	);

	// Im Plan, als Lieblingsgericht mit Zutaten für 3 Portionen
	await parent.goto('/app/meals');
	await expect(
		parent.getByTestId('meal-title').filter({ hasText: 'Lasagne al forno' })
	).toBeVisible();
	const dish = parent.getByTestId('dish').filter({ hasText: 'Lasagne al forno' });
	await dish.locator('summary').click();
	await expect(dish.getByRole('textbox')).toHaveValue(/375 g Rinderhack/);

	// Rezeptbuch: am Tag selbst aus dem Plan zu öffnen, mit Zubereitung
	await parent.getByTestId('meal-recipe-link').filter({ hasText: 'Lasagne al forno' }).click();
	await expect(parent).toHaveURL(/\/app\/meals\/rezeptbuch\/[0-9a-f-]{36}$/);
	await expect(parent.getByRole('heading', { name: 'Lasagne al forno' })).toBeVisible();
	await expect(parent.getByTestId('dish-next')).toContainText('Abend');
	await expect(parent.getByTestId('dish-steps')).toContainText('Heat the oil and fry the onion.');
	await expect(parent.getByTestId('dish-portions')).toHaveValue('3');
	const dishRows = parent.getByTestId('dish-ingredient');
	await expect(dishRows.filter({ hasText: 'Rinderhack' })).toContainText('375 g');
	await parent.getByRole('button', { name: 'Eine Portion mehr' }).click();
	await expect(dishRows.filter({ hasText: 'Rinderhack' })).toContainText('500 g');
	await parent.goto('/app/meals/rezeptbuch');
	await expect(
		parent.getByTestId('cookbook-entry').filter({ hasText: 'Lasagne al forno' })
	).toContainText('mit Rezept');

	// Einkaufsliste: Stückzahlen aufgerundet, Salz und Öl nicht drauf
	await expect(await shoppingItem('Rinderhack')).toContainText('375 g');
	await expect(await shoppingItem('Zwiebel')).toContainText('1');
	await expect(parent.getByTestId('item').filter({ hasText: 'Salz' })).toHaveCount(0);
});

test('Rezept per Link (Chefkoch & Co.) – Mengen werden zusammengerechnet', async () => {
	await parent.goto('/app/meals/rezepte');
	const url = parent.getByLabel('Adresse des Rezepts');

	await url.fill(`${MOCK_URL}/rezepte/kein-rezept.html`);
	await parent.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(parent.getByText(/kein Rezept gefunden/)).toBeVisible();

	await url.fill(`${MOCK_URL}/rezepte/chili.html`);
	await parent.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(parent.getByRole('heading', { name: 'Chili con Carne' })).toBeVisible();
	await expect(parent.getByText('Original für 4 Portionen')).toBeVisible();
	const rows = parent.getByTestId('recipe-ingredient');
	await expect(rows.filter({ hasText: 'Hackfleisch' })).toContainText('250 g');
	await expect(rows.filter({ hasText: 'Zwiebel' })).toContainText('1');
	await expect(parent.getByText('Zwiebeln würfeln und mit dem Hack anbraten.')).toBeVisible();

	await parent.getByLabel('Ins Rezeptbuch').uncheck();
	await parent.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(parent.getByTestId('recipe-saved')).toContainText('4 Zutaten auf der Einkaufsliste');

	// Noch einmal für 4 Portionen: 250 g + 500 g
	await parent.getByTestId('recipe-portions').fill('4');
	await parent.getByLabel('Ins Rezeptbuch').uncheck();
	await parent.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(parent.getByTestId('recipe-saved')).toContainText('zusammengerechnet');
	await expect(await shoppingItem('Hackfleisch')).toContainText('750 g');
	await expect(parent.getByTestId('item').filter({ hasText: 'Kidneybohnen' })).toContainText(
		'2 Dose'
	);
});

test('Aus dem Essensplan: Rezept für einen bestimmten Tag', async () => {
	await parent.goto('/app/meals');
	await parent.getByRole('button', { name: /^Mittag am Heute.*eintragen$/ }).click();
	await parent.getByTestId('meal-recipe-search').click();
	await expect(parent.getByTestId('recipe-plan-target')).toContainText(/Heute.* · Mittag/);
	await parent.getByLabel('Rezept suchen').fill('lasagna');
	await parent.getByRole('button', { name: 'Suchen' }).click();
	await parent.getByTestId('recipe-result').first().click();
	// Einplanen ist schon angehakt, Tag und Mahlzeit sind gesetzt
	await expect(parent.getByLabel('In den Essensplan eintragen')).toBeChecked();
	await expect(parent.getByLabel('Mahlzeit')).toHaveValue('lunch');
	await parent.getByLabel('Angehakte Zutaten auf die Einkaufsliste').selectOption('');
	await parent.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(parent.getByTestId('recipe-saved')).toContainText('eingeplant');
	await parent.goto('/app/meals');
	await expect(parent.getByTestId('meal-title').filter({ hasText: 'Lasagne' })).toHaveCount(2);
});

test('Spoonacular-Schlüssel: geprüft, verschlüsselt, mehr Treffer', async () => {
	await parent.goto('/app/meals/rezepte?q=Nudeln');
	await expect(parent.getByTestId('recipe-none')).toBeVisible();

	await parent.getByText('Mehr Rezepte mit Spoonacular').click();
	await parent.getByLabel('Spoonacular-API-Schlüssel').fill('falscher_schluessel');
	await parent.getByRole('button', { name: 'Prüfen und speichern' }).click();
	await expect(parent.getByText('Spoonacular lehnt den API-Schlüssel ab.')).toBeVisible();

	await parent.getByLabel('Spoonacular-API-Schlüssel').fill(SPOON_KEY);
	await parent.getByRole('button', { name: 'Prüfen und speichern' }).click();
	await expect(parent.getByText(/Spoonacular-Schlüssel geprüft und gespeichert/)).toBeVisible();
	expect(await parent.content()).not.toContain(SPOON_KEY);

	await parent.goto('/app/meals/rezepte?q=Nudeln');
	const hit = parent.getByTestId('recipe-result').filter({ hasText: 'Pasta with Garlic' });
	await expect(hit).toContainText('Spoonacular');
	await hit.click();
	// Original für 2, Vorschlag 2 Portionen
	const rows = parent.getByTestId('recipe-ingredient');
	await expect(rows.filter({ hasText: 'Nudeln' })).toContainText('200 g');
	await expect(rows.filter({ hasText: 'Knoblauch' })).toContainText('2 Zehen');
});

test('Unbekannte Quellen und Rezepte: 404', async () => {
	const res = await parent.request.get('/app/meals/rezepte/mealdb/52844');
	expect(res.status()).toBe(200);
	// Ungültige Quelle → 404
	expect((await parent.request.get('/app/meals/rezepte/chefkoch/1')).status()).toBe(404);
	expect((await parent.request.get('/app/meals/rezepte/mealdb/999')).status()).toBe(404);
});

test('Rezeptbuch: Zutaten neu umrechnen und einkaufen; am Tablet nachlesen', async ({
	browser
}) => {
	await parent.goto('/app/meals/rezeptbuch');
	await parent.getByTestId('cookbook-entry').filter({ hasText: 'Lasagne al forno' }).click();
	await parent.getByTestId('dish-portions').fill('6');
	const rows = parent.getByTestId('dish-ingredient');
	await expect(rows.filter({ hasText: 'Rinderhack' })).toContainText('750 g');
	for (const name of ['Lasagneplatten', 'Zwiebel']) {
		await rows.filter({ hasText: name }).getByRole('checkbox').uncheck();
	}
	await parent.getByRole('button', { name: 'Auf die Einkaufsliste' }).click();
	await expect(parent.getByRole('status')).toContainText(
		'1 Zutat auf der Einkaufsliste (1 mit schon vorhandenen zusammengerechnet).'
	);
	// 375 g (vom Übernehmen) + 750 g
	await expect(await shoppingItem('Rinderhack')).toContainText('1,13 kg');

	const tablet = await newPage(browser, TABLET);
	await pairTablet(parent, tablet);
	await tablet.goto('/kiosk/meals');
	await tablet.getByRole('link', { name: 'Rezept für Lasagne al forno' }).click();
	await expect(tablet).toHaveURL(/\/kiosk\/meals\/rezept\//);
	await expect(tablet.getByRole('heading', { name: 'Lasagne al forno' })).toBeVisible();
	// Heute auf dem Plan: so viele Portionen, wie mitessen (P10) – hier die beiden Eltern
	await expect(tablet.getByTestId('kiosk-portions')).toHaveText('2 Port.');
	await expect(
		tablet.getByTestId('kiosk-ingredient').filter({ hasText: 'Rinderhack' })
	).toContainText('250 g');
	await tablet.getByRole('button', { name: 'Eine Portion mehr' }).click();
	await expect(tablet.getByTestId('kiosk-portions')).toHaveText('3 Port.');
	await expect(
		tablet.getByTestId('kiosk-ingredient').filter({ hasText: 'Rinderhack' })
	).toContainText('375 g');
	const step = tablet.getByRole('button', { name: /Heat the oil/ });
	await step.click();
	await expect(step).toHaveAttribute('aria-pressed', 'true');
	await tablet.close();

	expect(
		(
			await parent.request.get('/app/meals/rezeptbuch/00000000-0000-0000-0000-000000000000')
		).status()
	).toBe(404);
	expect((await parent.request.get('/app/meals/rezeptbuch/kaputt')).status()).toBe(404);
});
