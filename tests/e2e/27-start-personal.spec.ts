import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { TABLET, addChild, createFamily, newPage, pairTablet } from './helpers';

test.describe.configure({ mode: 'serial' });

const MAMA = {
	name: 'Mama',
	email: 'mama.start@example.test',
	password: 'start-geheim-123',
	family: 'Familie Start'
};

let mama: Page;
let tablet: Page;

/** Geburtstag vor `years` Jahren (minus ein Tag, damit er sicher vorbei ist) */
function bornYearsAgo(years: number) {
	const d = new Date();
	d.setUTCFullYear(d.getUTCFullYear() - years);
	d.setUTCDate(d.getUTCDate() - 1);
	return d.toISOString().slice(0, 10);
}

async function openMember(name: string) {
	await mama.goto('/app/members');
	await mama.getByRole('link', { name: new RegExp(`^${name}`) }).click();
}

test.beforeAll(async ({ browser }) => {
	mama = await createFamily(browser, MAMA);
	await addChild(mama, 'Ben');
	tablet = await newPage(browser, TABLET);
	await pairTablet(mama, tablet);
});

test('Startseite je Person: kleines Kind sieht weniger, Eltern stellen es ein', async () => {
	// Geburtstag eintragen: drei Jahre alt → automatisch „Kleines Kind“
	await openMember('Ben');
	await mama.getByLabel('Geburtstag (optional)').fill(bornYearsAgo(3));
	await mama.getByRole('button', { name: 'Speichern', exact: true }).first().click();
	await expect(mama.getByText('Profil gespeichert.')).toBeVisible();
	const card = mama.getByTestId('start-settings');
	await expect(card.getByTestId('start-current')).toContainText('Automatisch: Kleines Kind');
	await expect(card.getByTestId('start-current')).toContainText('3 Jahre');

	// Niemand angemeldet: Familienansicht mit allem
	const start = tablet.getByTestId('start');
	await expect(start).toHaveAttribute('data-view', 'family');
	await expect(tablet.getByTestId('today-events')).toBeVisible();
	await expect(tablet.getByRole('heading', { name: 'Pinnwand' })).toBeVisible();

	// Ben tippt auf sein Bild: seine Startseite
	await tablet.getByTestId('member-Ben').click();
	await expect(start).not.toHaveAttribute('data-view', 'family');
	await expect(tablet.getByRole('heading', { name: 'Pinnwand' })).toBeVisible();

	// Mama wählt einzeln: nur Essen und Aufgaben, keine Pinnwand, keine Termine
	await card.getByText('Einzeln auswählen').click();
	for (const box of await card.getByRole('checkbox').all()) await box.uncheck();
	await card.getByRole('checkbox', { name: 'Essen', exact: true }).check();
	await card.getByRole('checkbox', { name: 'Aufgaben', exact: true }).check();
	await card.getByRole('button', { name: 'Auswahl speichern' }).click();
	await expect(mama.getByText('Startseite gespeichert.')).toBeVisible();
	await expect(card.getByTestId('start-current')).toContainText('eigene Auswahl');
	await expect(card.getByRole('checkbox', { checked: true })).toHaveCount(2);

	// Das Tablet übernimmt es live, ohne neu anzumelden
	await expect(tablet.getByRole('heading', { name: 'Pinnwand' })).toBeHidden({ timeout: 10_000 });
	await expect(tablet.getByTestId('today-events')).toBeHidden();
	await expect(tablet.getByRole('heading', { name: 'Heute' })).toHaveCount(0);

	const { violations } = await new AxeBuilder({ page: tablet })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.disableRules(['meta-viewport'])
		.analyze();
	expect(violations.map((v) => v.id)).toEqual([]);

	// Abmelden: wieder alles für die Familie
	await tablet.getByRole('button', { name: /Abmelden/ }).click();
	await expect(start).toHaveAttribute('data-view', 'family');
	await expect(tablet.getByRole('heading', { name: 'Pinnwand' })).toBeVisible();

	// Vorlage „Schulkind“, dann zurück auf automatisch
	await card.getByRole('button', { name: 'Schulkind' }).click();
	await expect(card.getByTestId('start-current')).toContainText('Eingestellt: Schulkind');
	await card.getByRole('button', { name: 'Automatisch nach Alter' }).click();
	await expect(card.getByTestId('start-current')).toContainText('Automatisch: Kleines Kind');
	await expect(card.getByRole('button', { name: 'Automatisch nach Alter' })).toHaveCount(0);

	// Eltern: automatisch „Alles“
	await openMember('Mama');
	await expect(mama.getByTestId('start-current')).toContainText('Automatisch: Alles');
	await expect(mama.getByTestId('start-current')).toContainText('Erwachsene');
});
