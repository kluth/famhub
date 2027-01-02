import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { addChild, createFamily, gotoReady } from './helpers';

/**
 * Übersichtlicher am Handy: „＋“ unten rechts öffnet ein Schnellmenü zum Neu-Anlegen (das zur
 * Seite Passende direkt am Daumen), Formulare kommen als Fenster von unten, und jeder Eintrag
 * lässt sich direkt am Stift bearbeiten.
 */
test.describe.configure({ mode: 'serial' });

const PAPA = {
	name: 'Papa',
	email: 'papa.schnell@example.test',
	password: 'schnellmenue-124-plus',
	family: 'Familie Schnell'
};
const sql = postgres(
	process.env.TEST_DATABASE_URL ?? 'postgres://famhub:famhub@localhost:5432/famhub_test',
	{ onnotice: () => {} }
);
test.afterAll(async () => {
	await sql.end();
});

async function axe(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(
		violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
	).toEqual([]);
}

async function quick(page: Page, label: string) {
	await page.getByRole('button', { name: 'Schnellmenü: Neu' }).click();
	await page.getByRole('link', { name: label }).click();
}

test('Schnellmenü, Formular-Fenster und Bearbeiten am Eintrag', async ({ browser }) => {
	test.setTimeout(150_000);
	const papa = await createFamily(browser, PAPA);
	await addChild(papa, 'Ben');
	await papa.setViewportSize({ width: 390, height: 844 });
	await gotoReady(papa, '/app');

	// Menü: alles zum Neu-Anlegen, auf der Übersicht in fester Reihenfolge
	const fab = papa.getByRole('button', { name: 'Schnellmenü: Neu' });
	await expect(fab).toHaveAttribute('aria-expanded', 'false');
	await fab.click();
	await expect(fab).toHaveAttribute('aria-expanded', 'true');
	const menu = papa.getByRole('list', { name: 'Neu anlegen' });
	await expect(menu.getByRole('link')).toHaveText([
		/Neuer Termin/,
		/Neue Aufgabe/,
		/Auf die Einkaufsliste/,
		/Notiz an die Pinnwand/,
		/Morgen-Erinnerung/,
		/Mitnehmen-Regel/,
		/Neue Anschaffung/
	]);
	await axe(papa);
	await papa.keyboard.press('Escape');
	await expect(menu).toHaveCount(0);
	await expect(fab).toBeFocused();

	// Neue Aufgabe: Fenster von unten statt langer Liste
	await quick(papa, 'Neue Aufgabe');
	await expect(papa).toHaveURL(/\/app\/chores$/);
	const create = papa.getByRole('dialog', { name: 'Neue Aufgabe' });
	await expect(create).toBeVisible();
	await create.getByLabel('Aufgabe', { exact: true }).fill('Zimmer aufräumen');
	await create.getByRole('button', { name: 'Aufgabe anlegen' }).click();
	await expect(create).toBeHidden();
	await expect(papa.getByText('Aufgabe angelegt.')).toBeVisible();

	// Auf der Aufgaben-Seite steht „Neue Aufgabe“ zuletzt – direkt über dem Daumen
	await fab.click();
	await expect(menu.getByRole('link').last()).toHaveText(/Neue Aufgabe/);
	await papa.keyboard.press('Escape');

	// Bearbeiten direkt am Eintrag
	await papa.getByRole('link', { name: 'Zimmer aufräumen bearbeiten' }).click();
	const edit = papa.getByRole('dialog', { name: 'Zimmer aufräumen' });
	await expect(edit).toBeVisible();
	await expect(papa).toHaveURL(/\/app\/chores$/);
	await axe(papa);
	await edit.getByLabel('Aufgabe', { exact: true }).fill('Zimmer richtig aufräumen');
	await edit.getByRole('button', { name: 'Speichern' }).click();
	await expect(edit).toBeHidden();
	await expect(papa.getByText('Zimmer richtig aufräumen').first()).toBeVisible();
	const [chore] = await sql<{ title: string }[]>`
		select c.title from chores c join families f on f.id = c.family_id
		where f.name = ${PAPA.family}`;
	expect(chore.title).toBe('Zimmer richtig aufräumen');

	// Esc schließt das Fenster ohne zu speichern
	await papa.getByRole('link', { name: 'Zimmer richtig aufräumen bearbeiten' }).click();
	await expect(papa.getByRole('dialog')).toBeVisible();
	await papa.keyboard.press('Escape');
	await expect(papa.getByRole('dialog')).toHaveCount(0);

	// Morgen-Erinnerung aus dem Menü, dann am Stift ändern
	await quick(papa, 'Morgen-Erinnerung');
	await expect(papa).toHaveURL(/\/app\/morning$/);
	const note = papa.getByRole('dialog', { name: 'Neue Erinnerung' });
	await expect(note).toBeVisible();
	await note.getByLabel('Woran erinnern?').fill('Arzt anrufen');
	await note.getByRole('button', { name: 'Erinnerung speichern' }).click();
	await expect(note).toBeHidden();
	const card = papa.getByTestId('morning-notes-card');
	await expect(card.getByTestId('morning-note-row')).toContainText('Arzt anrufen');
	await card.getByRole('button', { name: 'Arzt anrufen bearbeiten' }).click();
	const noteEdit = papa.getByRole('dialog', { name: 'Erinnerung ändern' });
	await expect(noteEdit.getByLabel('Woran erinnern?')).toHaveValue('Arzt anrufen');
	await noteEdit.getByLabel('Woran erinnern?').fill('Zahnarzt anrufen');
	await noteEdit.getByLabel('Erinnerung für').selectOption({ label: 'Ben' });
	await noteEdit.getByRole('button', { name: 'Erinnerung speichern' }).click();
	await expect(noteEdit).toBeHidden();
	await expect(papa.getByText('Erinnerung geändert.')).toBeVisible();
	await expect(card.getByTestId('morning-note-row')).toHaveCount(1);
	await expect(card.getByTestId('morning-note-row')).toContainText('Zahnarzt anrufen');
	await expect(card.getByTestId('morning-note-row')).toContainText('Ben ·');

	// Mitnehmen-Regel aus dem Menü, dann am Stift ändern
	await quick(papa, 'Mitnehmen-Regel');
	const rule = papa.getByRole('dialog', { name: 'Neu: Mitnehmen' });
	await expect(rule).toBeVisible();
	await rule.getByLabel('Was mitnehmen?').fill('Turnbeutel');
	await rule.getByRole('group', { name: 'Wochentage' }).getByText('Di', { exact: true }).click();
	await rule.getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(rule).toBeHidden();
	await expect(papa.getByTestId('pack-rule')).toContainText('Turnbeutel');
	await papa.getByRole('button', { name: 'Turnbeutel bearbeiten' }).click();
	const ruleEdit = papa.getByRole('dialog', { name: 'Mitnehmen ändern' });
	await expect(ruleEdit.getByLabel('Was mitnehmen?')).toHaveValue('Turnbeutel');
	await expect(ruleEdit.locator('input[name="weekday"][value="2"]')).toBeChecked();
	await ruleEdit.getByLabel('Was mitnehmen?').fill('Sportbeutel');
	await ruleEdit
		.getByRole('group', { name: 'Wochentage' })
		.getByText('Do', { exact: true })
		.click();
	await ruleEdit.getByRole('button', { name: 'Speichern' }).click();
	await expect(ruleEdit).toBeHidden();
	await expect(papa.getByTestId('pack-rule')).toHaveCount(1);
	await expect(papa.getByTestId('pack-rule')).toContainText('Sportbeutel');
	await expect(papa.getByTestId('pack-rule')).toContainText('Di, Do');

	// Einkauf und Pinnwand: der Cursor steht gleich im Eingabefeld
	await quick(papa, 'Auf die Einkaufsliste');
	await expect(papa).toHaveURL(/\/app\/shopping/);
	await expect(papa.locator('[data-quick-focus]')).toBeFocused();
	await quick(papa, 'Notiz an die Pinnwand');
	await expect(papa).toHaveURL(/\/app\/board$/);
	await expect(papa.getByLabel('Nachricht')).toBeFocused();
	await axe(papa);
});
