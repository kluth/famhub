import postgres from 'postgres';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { MOCK_URL, createFamily } from './helpers';
import { FP_ZIP } from './mock-flaschenpost.mjs';

test.describe.configure({ mode: 'serial' });

const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);

const PAPA = {
	name: 'Papa',
	email: 'papa.getraenke@example.test',
	password: 'getraenke-geheim-123',
	family: 'Familie Kistenschlepper'
};

let papa: Page;

async function addToList(page: Page, text: string) {
	await page.getByLabel('Artikel hinzufügen').fill(text);
	await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
	await expect(page.getByLabel('Artikel hinzufügen')).toHaveValue('');
}

test.beforeAll(async ({ browser }) => {
	papa = await createFamily(browser, PAPA);
});

test.afterAll(async () => {
	await sql.end();
});

test('Flaschenpost: Postleitzahl, Treffer mit Pfand, Mindestbestellwert, Wahl merken', async () => {
	await papa.goto('/app/shopping');
	await addToList(papa, '2 Wasser');
	await addToList(papa, 'Cola');
	await addToList(papa, 'Zahnseide');
	await papa.getByTestId('flaschenpost-link').click();
	await expect(papa.getByRole('heading', { name: 'Wohin liefert Flaschenpost?' })).toBeVisible();

	// Nicht belieferte Postleitzahl: Hinweis am Feld, nichts gespeichert
	await papa.getByLabel('Postleitzahl').fill('99999');
	await papa.getByRole('button', { name: 'Prüfen' }).click();
	await expect(
		papa.getByText('Flaschenpost liefert leider nicht an diese Postleitzahl.')
	).toBeVisible();
	await papa.getByLabel('Postleitzahl').fill(FP_ZIP);
	await papa.getByRole('button', { name: 'Prüfen' }).click();

	await expect(papa.getByTestId('fp-terms')).toContainText(`Liefert nach ${FP_ZIP} Frankfurt`);
	await expect(papa.getByTestId('fp-terms')).toContainText('Mindestbestellwert 29,00');
	const rows = papa.getByTestId('fp-row');
	await expect(rows).toHaveCount(3);

	// „Wasser“ ist nur ein Bereich: nichts vorausgewählt, aber Auswahl da; Kiste ausverkauft = gesperrt
	const water = papa.getByLabel('Flaschenpost-Artikel für Wasser');
	await expect(water.locator('option:checked')).toHaveText('– nicht bei Flaschenpost –');
	await expect(water.locator('option', { hasText: 'Bergbrunn' })).toBeDisabled();
	await expect(papa.getByLabel('Anzahl Wasser')).toHaveValue('2');
	// „Cola“ trifft sicher: vorausgewählt
	await expect(
		papa.getByLabel('Flaschenpost-Artikel für Cola').locator('option:checked')
	).toHaveText(/Kola Cola Classic · 12 x 1L \(PET\) · 12,99/);
	await expect(rows.filter({ hasText: 'Zahnseide' })).toContainText('Passt zu keinem Bereich');

	// Summe mit Pfand; unter dem Mindestbestellwert
	const sum = papa.getByTestId('fp-sum');
	await expect(sum).toContainText('12,99');
	await expect(papa.getByTestId('fp-missing')).toContainText('Noch 16,01');

	await water.selectOption('5001');
	// 2 × 6,99 + 12,99 = 26,97 Waren, 3 × 3,30 Pfand, 3,90 Lieferung
	await expect(sum).toContainText('26,97');
	await expect(sum).toContainText('9,90');
	await expect(sum).toContainText('40,77');
	await expect(papa.getByTestId('fp-missing')).toContainText('Noch 2,03');
	await papa.getByLabel('Anzahl Wasser').fill('3');
	await expect(papa.getByTestId('fp-missing')).toHaveCount(0);
	await expect(sum).toContainText('Ab 49,00');

	// Link in den Shop
	await expect(
		rows.filter({ hasText: 'Cola' }).getByRole('link', { name: 'im Shop' })
	).toHaveAttribute('href', 'https://www.flaschenpost.de/p/kola/kola-cola-classic');

	const { violations } = await new AxeBuilder({ page: papa })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);

	// Wahl merken und abhaken
	await papa.getByLabel('Gewählte Artikel auf der Liste abhaken').check();
	await papa.getByRole('button', { name: 'Wahl merken' }).click();
	await expect(papa.getByTestId('fp-saved')).toContainText('2 Artikel gemerkt und abgehakt');
	const [family] = await sql<{ id: string; flaschenpost_zip: string }[]>`
		select id, flaschenpost_zip from families where name = ${PAPA.family}`;
	expect(family.flaschenpost_zip).toBe(FP_ZIP);
	const saved = await sql<{ key: string; sku: string }[]>`
		select key, sku from flaschenpost_products where family_id = ${family.id} order by key`;
	expect(saved).toEqual([
		{ key: 'cola', sku: '6001' },
		{ key: 'wasser', sku: '5001' }
	]);

	// Beim nächsten Mal ist die gemerkte Kiste vorausgewählt – mit frischem Preis aus dem Shop
	await papa.goto('/app/shopping');
	await addToList(papa, 'Wasser');
	const before = (await (await fetch(`${MOCK_URL}/flaschenpost/_state`)).json()) as {
		byIds: number;
	};
	await papa.getByTestId('flaschenpost-link').click();
	await expect(
		papa.getByLabel('Flaschenpost-Artikel für Wasser').locator('option:checked')
	).toHaveText(/Talquelle Spritzig · 12 x 1L \(PET\)/);
	const after = (await (await fetch(`${MOCK_URL}/flaschenpost/_state`)).json()) as {
		byIds: number;
	};
	expect(after.byIds).toBeGreaterThan(before.byIds);
});

test('Flaschenpost: ungültige Postleitzahl wird abgelehnt', async () => {
	const res = await papa.request.post('/app/shopping/flaschenpost?/zip', {
		form: { zip: '1234' },
		headers: { origin: new URL(papa.url()).origin }
	});
	expect(await res.text()).toContain('fünfstellige Postleitzahl');
});
