import { expect, test, type Page } from '@playwright/test';
import { TABLET, addChild, createFamily, newPage, pairTablet, showTile } from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.einkauf@example.test',
	password: 'einkauf-geheim-123',
	family: 'Familie Einkauf'
};

let parent: Page;
let tablet: Page;

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, MAMA);
	tablet = await newPage(browser, TABLET);
});

async function addItem(page: Page, text: string) {
	await page.getByLabel('Artikel hinzufügen').fill(text);
	await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
	await expect(page.getByLabel('Artikel hinzufügen')).toHaveValue('');
}

test('Artikel am Handy hinzufügen: Menge erkannt, Kategorie automatisch, nach Gang sortiert', async () => {
	await parent.goto('/app/shopping');
	await expect(parent.getByRole('link', { name: /Supermarkt/ })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(parent.getByText('Die Liste ist leer.')).toBeVisible();

	await addItem(parent, '2 Liter Milch');
	await addItem(parent, 'Bananen');
	await addItem(parent, 'Klopapier');
	await addItem(parent, 'Zauberwürfel');

	const milk = parent.getByTestId('category-kuehlregal').getByTestId('item');
	await expect(milk).toContainText('Milch');
	await expect(milk).toContainText('2 Liter');
	await expect(parent.getByTestId('category-obst_gemuese')).toContainText('Bananen');
	await expect(parent.getByTestId('category-drogerie')).toContainText('Klopapier');
	await expect(parent.getByTestId('category-sonstiges')).toContainText('Zauberwürfel');

	// Gang-Reihenfolge: Obst & Gemüse vor Kühlregal vor Drogerie
	const sections = await parent
		.locator('section[data-testid^="category-"]')
		.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
	expect(sections).toEqual([
		'category-obst_gemuese',
		'category-kuehlregal',
		'category-drogerie',
		'category-sonstiges'
	]);

	// Doppelt hinzufügen führt zusammen
	await addItem(parent, 'milch');
	await expect(parent.getByText('„Milch“ steht schon auf der Liste.')).toBeVisible();
	await expect(parent.getByTestId('item').filter({ hasText: 'Milch' })).toHaveCount(1);
});

test('Kategorie korrigieren wird gelernt', async () => {
	await parent.getByRole('button', { name: 'Zauberwürfel bearbeiten' }).click();
	const dialog = parent.getByRole('dialog', { name: 'Artikel bearbeiten' });
	await dialog.getByText('Süßes & Snacks').click();
	await dialog.getByRole('button', { name: 'Speichern' }).click();
	await expect(dialog).toBeHidden();
	await expect(parent.getByTestId('category-suesses')).toContainText('Zauberwürfel');

	// Löschen und neu hinzufügen: landet wieder bei Süßes
	await parent.getByRole('button', { name: 'Zauberwürfel bearbeiten' }).click();
	await dialog.getByRole('button', { name: 'Artikel löschen' }).click();
	await expect(parent.getByTestId('item').filter({ hasText: 'Zauberwürfel' })).toHaveCount(0);
	await addItem(parent, 'Zauberwürfel');
	await expect(parent.getByTestId('category-suesses')).toContainText('Zauberwürfel');
});

test('Tablet sieht Änderungen live und hakt ohne Anmeldung ab', async () => {
	await addChild(parent, 'Paul');
	await pairTablet(parent, tablet);
	await expect(await showTile(tablet, tablet.getByTestId('badge-shopping'))).toHaveText('4');

	await tablet.getByRole('link', { name: /Einkauf/ }).click();
	await expect(tablet).toHaveURL(/\/kiosk\/shopping$/);
	await expect(tablet.getByTestId('item').filter({ hasText: 'Bananen' })).toBeVisible();

	// Live vom Handy
	await parent.goto('/app/shopping');
	await addItem(parent, 'Brot');
	await expect(tablet.getByTestId('category-backwaren')).toContainText('Brot', { timeout: 10_000 });

	// Abhaken am Tablet → live am Handy im Wagen
	await tablet.getByRole('button', { name: 'Bananen abhaken' }).click();
	await expect(tablet.getByRole('region', { name: 'Im Wagen' })).toContainText('Bananen');
	await expect(parent.getByRole('region', { name: 'Im Wagen' })).toContainText('Bananen', {
		timeout: 10_000
	});
	await expect(tablet.getByTestId('badge-shopping')).toHaveText('4');

	// Am Tablet hinzufügen
	await addItem(tablet, '6 Eier');
	await expect(tablet.getByTestId('category-kuehlregal')).toContainText('Eier');
	await expect(parent.getByTestId('category-kuehlregal')).toContainText('Eier', {
		timeout: 10_000
	});
});

test('Vorschläge aus dem Verlauf und Erledigte entfernen', async () => {
	await tablet.getByRole('button', { name: 'Erledigte entfernen' }).click();
	await expect(tablet.getByRole('region', { name: 'Im Wagen' })).toBeHidden();
	await expect(tablet.getByTestId('item').filter({ hasText: 'Bananen' })).toHaveCount(0);

	// Bananen erscheinen jetzt als Vorschlag, Milch (noch offen) nicht
	const suggestions = tablet.getByTestId('suggestions');
	await expect(suggestions.getByRole('button', { name: 'Bananen hinzufügen' })).toBeVisible();
	await expect(suggestions.getByRole('button', { name: 'Milch hinzufügen' })).toHaveCount(0);
	await suggestions.getByRole('button', { name: 'Bananen hinzufügen' }).click();
	await expect(tablet.getByTestId('category-obst_gemuese')).toContainText('Bananen');
	await tablet.getByRole('button', { name: 'Brot abhaken' }).click();
	await expect(tablet.getByRole('region', { name: 'Im Wagen' })).toContainText('Brot');
	await tablet.screenshot({ path: 'test-results/kiosk-einkauf.png' });
});

test('Eltern verwalten Listen und Gang-Reihenfolge', async () => {
	await parent.goto('/app/shopping');
	await parent.getByRole('button', { name: 'Listen verwalten' }).click();

	// Drogerie im eigenen Laden ganz nach vorne… hier: Kühlregal eins nach oben
	await parent.getByRole('button', { name: 'Milch, Käse & Kühlregal nach oben' }).click();
	await expect(parent.getByTestId('order-kuehlregal')).toContainText('2.');
	await parent.getByRole('button', { name: 'Milch, Käse & Kühlregal nach oben' }).click();
	await expect(parent.getByTestId('order-kuehlregal')).toContainText('1.');

	const first = parent.locator('section[data-testid^="category-"]').first();
	await expect(first).toHaveAttribute('data-testid', 'category-kuehlregal');

	// Neue Liste
	await parent.getByLabel('Name').last().fill('Baumarkt');
	await parent.getByRole('button', { name: 'Liste anlegen' }).click();
	await expect(parent.getByRole('link', { name: /Baumarkt/ })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await addItem(parent, 'Schrauben');
	await expect(parent.getByTestId('item').filter({ hasText: 'Schrauben' })).toBeVisible();
	await expect(parent.getByTestId('item').filter({ hasText: 'Milch' })).toHaveCount(0);

	// Tablet kennt die neue Liste
	await expect(tablet.getByRole('link', { name: /Baumarkt/ })).toBeVisible({ timeout: 10_000 });
});

test('Fremde Familien sehen keine Artikel', async ({ browser }) => {
	const other = await createFamily(browser, {
		name: 'Fremd',
		email: 'fremd.einkauf@example.test',
		password: 'fremd-geheim-123',
		family: 'Familie Nachbar'
	});
	await other.goto('/app/shopping');
	await expect(other.getByText('Die Liste ist leer.')).toBeVisible();
	await expect(other.getByTestId('item')).toHaveCount(0);
	await expect(other.getByRole('link', { name: /Baumarkt/ })).toHaveCount(0);
});
