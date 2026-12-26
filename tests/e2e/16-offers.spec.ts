import { expect, test, type Page } from '@playwright/test';
import { TABLET, createFamily, newPage, pairTablet } from './helpers';

test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.angebote@example.test',
	password: 'sparen-macht-spass-1',
	family: 'Familie Schnäppchen'
};

let parent: Page;

function item(name: string) {
	return parent
		.getByRole('listitem')
		.filter({ has: parent.getByTestId('item') })
		.filter({
			hasText: name
		});
}

async function addToList(text: string) {
	await parent.getByLabel('Artikel hinzufügen').fill(text);
	await parent.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(parent.getByLabel('Artikel hinzufügen')).toHaveValue('');
}

test.beforeAll(async ({ browser }) => {
	parent = await createFamily(browser, PAPA);
});

test('Ohne Postleitzahl: Preise geschätzt, eigene Preise gemerkt', async () => {
	await parent.goto('/app/shopping');
	await addToList('500 g Butter');
	await addToList('Brokkoli');
	// Butter ca. 1,79 € je 250 g → 3,58 €
	await expect(item('Butter').getByTestId('item-price')).toHaveText('ca. 3,58 €');
	await expect(parent.getByTestId('shopping-total')).toContainText('Einkauf ca. 5,07 €');
	await expect(parent.getByTestId('shopping-total')).toContainText('2 geschätzt');

	// Eigenen Preis eintragen: gilt ab jetzt für diese Menge
	await parent.getByRole('button', { name: 'Butter bearbeiten' }).click();
	await parent.getByTestId('item-price-input').fill('3,10');
	await parent.getByRole('button', { name: 'Speichern' }).click();
	await expect(item('Butter').getByTestId('item-price')).toHaveText('3,10 €');
	await expect(parent.getByTestId('shopping-total')).toContainText('1 geschätzt');

	await parent.getByRole('button', { name: 'Butter bearbeiten' }).click();
	await parent.getByTestId('item-price-input').fill('drei');
	await parent.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Preis bitte als Zahl, z. B. 1,49.')).toBeVisible();
});

test('Postleitzahl eintragen, Angebote suchen und mit Markt auf die Liste', async () => {
	await parent.goto('/app/shopping');
	await parent.getByTestId('offers-link').click();
	await expect(parent).toHaveURL(/\/app\/shopping\/angebote$/);
	await parent.getByTestId('offers-zip').fill('5066');
	await parent.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByText('Bitte eine fünfstellige Postleitzahl eingeben.')).toBeVisible();
	await parent.getByTestId('offers-zip').fill('50667');
	await parent.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByRole('button', { name: 'PLZ 50667' })).toBeVisible();

	await parent.getByLabel('Angebote suchen').fill('Kaffee');
	await parent.getByRole('button', { name: 'Suchen' }).click();
	const offer = parent.getByTestId('offer').filter({ hasText: 'Krönung' });
	await expect(offer).toContainText('Lidl');
	await expect(offer).toContainText('4,99 €');
	await expect(offer).toContainText('6,99 €');
	await offer.getByTestId('offer-add').click();
	await expect(parent.getByTestId('offer-added')).toContainText(
		'Jacobs Krönung Kaffee gemahlen (Lidl) steht auf der Liste.'
	);

	await parent.goto('/app/shopping');
	const coffee = item('Krönung');
	await expect(coffee).toContainText('500 g');
	await expect(coffee.getByTestId('item-offer')).toContainText('Lidl · 4,99 €');
	await expect(coffee.getByTestId('item-price')).toHaveText('4,99 €');
});

test('Angebote zu Artikeln der Liste – nur gültige, nur passende', async () => {
	await parent.goto('/app/shopping');
	await addToList('Milch');
	// Im Hintergrund geladen, dann lädt die Liste von selbst neu
	const milk = item('Milch');
	await expect(milk.getByTestId('item-offer-hint')).toContainText('Angebot: Lidl 0,99 €', {
		timeout: 15_000
	});
	// Rewe (abgelaufen, 0,50 €) und Milchschokolade (Penny, 0,79 €) zählen nicht
	await expect(milk.getByTestId('item-price')).toHaveText('0,99 €');
	await expect(parent.getByTestId('shopping-total')).toContainText('im Angebot');

	// Angebot übernehmen: der Artikel bekommt den Markt dazu
	await parent.getByRole('button', { name: 'Milch bearbeiten' }).click();
	await parent.getByRole('button', { name: 'Angebot übernehmen' }).click();
	await expect(milk.getByTestId('item-offer')).toContainText('Lidl · 0,99 €');
	await expect(item('Milch')).toHaveCount(1);
});

test('Andere Namen finden Angebote – nach Regeln und von Hand', async () => {
	await parent.goto('/app/shopping');
	// „Tempos“ heißt im Prospekt Taschentücher (Regel ohne KI)
	await addToList('Tempos');
	await expect(item('Tempos').getByTestId('item-offer-hint')).toContainText(
		'Angebot: Lidl 1,99 €',
		{ timeout: 15_000 }
	);
	// „Schwammerl“ kennt keine Regel: von Hand „Champignons“ eintragen
	await addToList('Schwammerl');
	await expect(item('Schwammerl').getByTestId('item-offer-hint')).toHaveCount(0);
	await parent.getByRole('button', { name: 'Schwammerl bearbeiten' }).click();
	const dialog = parent.getByRole('dialog', { name: 'Artikel bearbeiten' });
	await expect(dialog.getByTestId('item-aliases')).toHaveAttribute(
		'placeholder',
		'leer = automatisch'
	);
	await dialog.getByTestId('item-aliases').fill('Champignons, Pilze');
	await dialog.getByRole('button', { name: 'Speichern' }).click();
	await expect(dialog).toBeHidden();
	await expect(item('Schwammerl').getByTestId('item-offer-hint')).toContainText(
		'Angebot: Lidl 1,49 €',
		{ timeout: 15_000 }
	);
	// Angebot übernehmen hängt es an den Artikel, statt einen neuen anzulegen
	await parent.getByRole('button', { name: 'Schwammerl bearbeiten' }).click();
	await dialog.getByRole('button', { name: 'Angebot übernehmen' }).click();
	await expect(item('Schwammerl').getByTestId('item-offer')).toContainText('Lidl · 1,49 €');
	await expect(item('Champignons')).toHaveCount(0);
});

test('Nur bestimmte Märkte', async () => {
	await parent.goto('/app/shopping/angebote');
	await parent.getByRole('button', { name: 'PLZ 50667' }).click();
	await parent.getByRole('checkbox', { name: 'Aldi Süd' }).check();
	await parent.getByRole('button', { name: 'Speichern' }).click();
	await expect(parent.getByRole('status').filter({ hasText: 'Gespeichert.' })).toBeVisible();

	await parent.getByLabel('Angebote suchen').fill('Milch');
	await parent.getByRole('button', { name: 'Suchen' }).click();
	await expect(parent.getByTestId('offer-results').getByTestId('offer')).toHaveCount(1);
	await expect(parent.getByTestId('offer-results')).not.toContainText('Lidl');

	await parent.goto('/app/shopping');
	await addToList('H-Milch');
	await expect(item('H-Milch').getByTestId('item-offer-hint')).toContainText('Aldi Süd 1,05 €', {
		timeout: 15_000
	});
	await parent.screenshot({ path: 'test-results/einkauf-preise.png', fullPage: true });
});

test('Tablet zeigt Angebote und Summe', async ({ browser }) => {
	const tablet = await newPage(browser, TABLET);
	await pairTablet(parent, tablet);
	await tablet.goto('/kiosk/shopping');
	await expect(tablet.getByTestId('shopping-total')).toContainText('Einkauf');
	await expect(tablet.getByTestId('item-offer').filter({ hasText: 'Lidl · 4,99 €' })).toBeVisible();
	await tablet.close();
});
