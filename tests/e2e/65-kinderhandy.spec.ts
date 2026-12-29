import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addChild, createFamily, newPage } from './helpers';

/**
 * Kinderkonto aufs eigene Handy (P18): QR-Code der Eltern meldet das Handy als Kind an. Das
 * Kind sieht nur seine Bereiche; die Eltern können das Handy jederzeit trennen.
 */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama Handy',
	email: 'mama.handy@example.test',
	password: 'lina-hat-jetzt-ein-handy-5',
	family: 'Familie Handy'
};

let mama: Page;
let lina: Page;

test.beforeAll(async ({ browser }) => {
	test.setTimeout(90_000);
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');
});

test('QR-Code: Lina hat FamHub auf dem eigenen Handy', async ({ browser }) => {
	await mama.goto('/app/members');
	const row = mama.getByTestId('child-phone').filter({ hasText: 'Lina' });
	await expect(row).toContainText('ohne Handy');
	await row.getByRole('button', { name: 'QR-Code fürs Handy von Lina' }).click();
	const qr = row.getByTestId('child-qr');
	await expect(qr.locator('svg')).toBeVisible();
	const url = await qr.getByTestId('invite-url').inputValue();
	expect(url).toContain('/kind/');
	const results = await new AxeBuilder({ page: mama }).analyze();
	expect(results.violations).toEqual([]);

	lina = await newPage(browser);
	await lina.goto(url);
	await expect(lina).toHaveURL(/\/app$/);
	// Aufgaben, Wunschzettel und Abholung gehen – Einkauf, Einstellungen, Termin anlegen nicht
	await lina.goto('/app/chores');
	await expect(lina).toHaveURL(/\/app\/chores$/);
	await lina.goto('/app/wishes');
	await expect(lina).toHaveURL(/\/app\/wishes$/);
	for (const closed of ['/app/settings', '/app/shopping', '/app/members', '/app/calendar/new']) {
		await lina.goto(closed);
		await expect(lina).toHaveURL(/\/app$/);
	}
	await expect(lina.getByRole('link', { name: 'Einkauf' })).toHaveCount(0);
	await lina.goto('/app/more');
	await expect(lina.getByRole('link', { name: /^Wunschzettel/ })).toBeVisible();
	await expect(lina.getByRole('link', { name: /^Elternbrief lesen/ })).toHaveCount(0);
	// Ein Link gilt nur einmal
	const second = await newPage(browser);
	expect((await second.goto(url))?.status()).toBe(404);
	await second.close();

	await mama.reload();
	await expect(row).toContainText('mit eigenem Handy');
});

test('Handy trennen: Lina ist abgemeldet und bleibt in der Familie', async () => {
	await mama.goto('/app/members');
	const row = mama.getByTestId('child-phone').filter({ hasText: 'Lina' });
	await row.getByRole('button', { name: 'Handy trennen: Lina' }).click();
	await expect(mama.getByText('Linas Handy ist getrennt.')).toBeVisible();
	await expect(row).toContainText('ohne Handy');
	await lina.goto('/app');
	await expect(lina).toHaveURL(/\/login/);
});
