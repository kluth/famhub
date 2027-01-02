import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { addChild, createFamily, gotoReady } from './helpers';

/**
 * Schlanke Ansichten: Erklärtexte kommen erst mit „?“ oben, Einstellungen und Seltenes sind
 * zugeklappt (eine Zeile Stand), „Mehr“ ist ein Kachelraster – erreichbar bleibt alles.
 */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.schlank@example.test',
	password: 'schlank-125-minimal',
	family: 'Familie Schlank'
};
const PHONE = { width: 390, height: 844 };

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

let papa: Page;

test.beforeAll(async ({ browser }) => {
	papa = await createFamily(browser, PAPA);
	await papa.setViewportSize(PHONE);
	await addChild(papa, 'Lina');
});

test('Erklärtexte nur mit „?“, gemerkt auf dem Gerät', async () => {
	await gotoReady(papa, '/app/morning');
	const hint = papa.getByText('Vor dem Losgehen zeigt das Tablet jedem Kind');
	await expect(hint).toBeHidden();

	const toggle = papa.getByTestId('help-toggle');
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-pressed', 'true');
	await expect(hint).toBeVisible();

	// Bleibt an, auch auf anderen Seiten und nach dem Neuladen
	await gotoReady(papa, '/app/evening');
	await expect(papa.getByText('Abends zeigt das Tablet jedem Kind')).toBeVisible();
	await papa.getByTestId('help-toggle').click();
	await expect(papa.getByText('Abends zeigt das Tablet jedem Kind')).toBeHidden();
	await gotoReady(papa, '/app/evening');
	await expect(papa.getByText('Abends zeigt das Tablet jedem Kind')).toBeHidden();
});

test('Mehr: Kacheln ohne Beschreibung, die Suche findet trotzdem', async () => {
	await gotoReady(papa, '/app/more');
	const health = papa.getByRole('link', { name: 'Gesundheit', exact: true });
	await expect(health).toBeVisible();
	// Die Beschreibung steht nur noch im Tooltip
	await expect(health).toHaveAttribute('title', /Medikamente/);
	await axe(papa);

	await papa.getByLabel('Bereich suchen').fill('Impfung');
	await expect(health).toBeVisible();
	await expect(papa.getByRole('link', { name: 'Bringen & Abholen', exact: true })).toHaveCount(0);
});

test('Einstellungen: zugeklappt mit Stand, Link auf #id klappt auf, offen bleibt offen', async () => {
	await gotoReady(papa, '/app/settings');
	const family = papa.locator('details', {
		has: papa.getByRole('heading', { name: 'Familie', exact: true })
	});
	await expect(family).not.toHaveAttribute('open');
	await expect(family).toContainText('Familie Schlank · Europe/Berlin');
	await expect(papa.getByLabel('Familienname')).toBeHidden();
	await axe(papa);

	await family.getByRole('heading', { name: 'Familie', exact: true }).click();
	await expect(papa.getByLabel('Familienname')).toBeVisible();
	await papa.reload();
	await papa.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	await expect(papa.getByLabel('Familienname')).toBeVisible();

	// Sprung von anderswo: „Einstellungen → Anmeldung am Tablet“
	await gotoReady(papa, '/app/settings#anmeldung');
	await expect(papa.locator('#anmeldung')).toHaveAttribute('open');
	await expect(papa.getByLabel('Gesicht erkennen')).toBeVisible();
	await expect(papa.locator('#verstehen')).not.toHaveAttribute('open');
});

test('Morgen und Abend: Fahrplan zu, sobald eingerichtet – Stand von heute bleibt sichtbar', async () => {
	await gotoReady(papa, '/app/morning');
	const lina = papa.getByTestId('plan-Lina');
	// Noch nicht eingerichtet: offen
	await expect(lina.getByLabel('Montag losgehen um')).toBeVisible();
	for (const day of ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'])
		await lina.getByLabel(`${day} losgehen um`).fill('07:30');
	await lina.getByRole('button', { name: 'Speichern' }).click();
	await expect(lina.getByRole('status')).toBeVisible();
	// Nach dem Speichern bleibt er offen …
	await expect(lina.getByLabel('Montag losgehen um')).toBeVisible();
	// … beim nächsten Besuch ist er zu, der Stand steht oben
	await gotoReady(papa, '/app/morning');
	await expect(lina.getByLabel('Montag losgehen um')).toBeHidden();
	await expect(lina.getByTestId('plan-today')).toBeVisible();
	await lina.getByText('Fahrplan einstellen').click();
	await expect(lina.getByLabel('Montag losgehen um')).toHaveValue('07:30');
	await axe(papa);
});

test('Sprachbefehle: Bereiche zu, Suche klappt auf', async () => {
	await gotoReady(papa, '/app/sprachbefehle');
	await expect(papa.getByTestId('command-deadline.add')).toBeHidden();
	await papa.getByLabel('Befehl suchen').fill('frist');
	await expect(papa.getByTestId('command-deadline.add')).toBeVisible();
	await axe(papa);
});
