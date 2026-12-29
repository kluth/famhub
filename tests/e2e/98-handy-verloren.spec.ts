import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addChild, createFamily, newPage } from './helpers';

/** P14: Wo bin ich angemeldet? – einzeln abmelden, und „Handy verloren“ durch ein Elternteil */
test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.fundbuero@example.test',
	password: 'handy-weg-98-zum-glueck',
	family: 'Familie Fundbüro'
};

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

test('Geräte sehen, einzeln abmelden und Handy verloren', async ({ browser }) => {
	test.setTimeout(120_000);
	const mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Lina');

	// Zweite Anmeldung (z. B. Laptop)
	const laptop = await newPage(browser);
	await laptop.goto('/login');
	await laptop.getByLabel('E-Mail').fill(MAMA.email);
	await laptop.getByLabel('Passwort').fill(MAMA.password);
	await laptop.getByRole('button', { name: 'Anmelden' }).click();
	await expect(laptop).toHaveURL(/\/app$/, { timeout: 30_000 });

	await mama.goto('/app/ich');
	const list = mama.getByTestId('me-sessions');
	await expect(list.getByTestId('session-row')).toHaveCount(2);
	await expect(list.getByTestId('session-row').first()).toContainText('dieses Gerät');
	await expect(list.getByTestId('session-row').nth(1)).toContainText('zuletzt aktiv');
	await axe(mama);
	await list
		.getByTestId('session-row')
		.nth(1)
		.getByRole('button', { name: /^Abmelden/ })
		.click();
	await expect(mama.getByTestId('me-saved')).toContainText('Das Gerät ist abgemeldet.');
	await expect(list.getByTestId('session-row')).toHaveCount(1);
	await laptop.goto('/app');
	await expect(laptop).toHaveURL(/\/login/);

	// Lina hat ein eigenes Handy – und verliert es
	await mama.goto('/app/members');
	const row = mama.getByTestId('child-phone').filter({ hasText: 'Lina' });
	await row.getByRole('button', { name: 'QR-Code fürs Handy von Lina' }).click();
	const url = await row.getByTestId('child-qr').getByTestId('invite-url').inputValue();
	const lina = await newPage(browser);
	await lina.goto(url);
	await expect(lina).toHaveURL(/\/app$/);
	await lina.goto('/app/ich');
	await expect(lina.getByTestId('me-sessions')).toContainText('Eigenes Handy (QR-Code)');

	await mama.goto('/app/members');
	await mama.locator('a[href^="/app/members/"]').filter({ hasText: 'Lina' }).first().click();
	const lost = mama.getByTestId('lost-phone');
	await expect(lost).toContainText('Lina ist auf 1 Gerät angemeldet');
	await axe(mama);
	mama.once('dialog', (d) => void d.accept());
	await lost.getByRole('button', { name: 'Überall abmelden' }).click();
	await expect(mama.getByRole('status')).toContainText('Lina ist überall abgemeldet');
	await expect(lost).toHaveCount(0);
	await lina.goto('/app');
	await expect(lina).not.toHaveURL(/\/app$/);
	// Im Protokoll nachvollziehbar
	await mama.goto('/app/protokoll');
	await expect(mama.getByText('Handy verloren: Lina überall abgemeldet')).toBeVisible();
});
